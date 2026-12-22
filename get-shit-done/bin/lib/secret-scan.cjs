/**
 * Secret scan of the staged index, run from a git pre-commit hook.
 *
 * A pre-commit hook sees the index exactly as it will be committed, so this
 * covers `git commit -a`, pathspec commits and commits made outside Claude
 * Code, which a PreToolUse hook cannot see.
 *
 * Patterns mirror scripts/secret-scan.sh (the CI scan); keep the two in step.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { output, error } = require('./core.cjs');

const SECRET_PATTERNS = [
  ['AWS Access Key', /AKIA[0-9A-Z]{16}/],
  ['AWS Secret Key', /aws_secret_access_key\s*=\s*[A-Za-z0-9/+=]{40}/],
  ['OpenAI API Key', /sk-[A-Za-z0-9]{20,}/],
  ['Anthropic API Key', /sk-ant-[A-Za-z0-9_-]{20,}/],
  ['GitHub PAT', /ghp_[A-Za-z0-9]{36}/],
  ['GitHub OAuth', /gho_[A-Za-z0-9]{36}/],
  ['GitHub App Token', /ghs_[A-Za-z0-9]{36}/],
  ['GitHub Fine-grained PAT', /github_pat_[A-Za-z0-9_]{20,}/],
  ['Stripe Secret Key', /sk_live_[A-Za-z0-9]{24,}/],
  ['Stripe Publishable Key', /pk_live_[A-Za-z0-9]{24,}/],
  ['Private Key Header', /-----BEGIN\s+(RSA|EC|DSA|OPENSSH)?\s*PRIVATE\s+KEY-----/],
  ['Generic API Key Assignment', /api[_-]?key\s*[:=]\s*['"][A-Za-z0-9_-]{20,}['"]/],
  ['Generic Secret Assignment', /secret\s*[:=]\s*['"][A-Za-z0-9_-]{20,}['"]/],
  ['Generic Token Assignment', /token\s*[:=]\s*['"][A-Za-z0-9_-]{20,}['"]/],
  ['Generic Password Assignment', /password\s*[:=]\s*['"][^'"]{8,}['"]/],
  ['Slack Bot Token', /xoxb-[0-9]{10,}-[A-Za-z0-9]{20,}/],
  ['Slack Webhook', /hooks\.slack\.com\/services\/T[A-Z0-9]{8,}\/B[A-Z0-9]{8,}\/[A-Za-z0-9]{24}/],
  ['Google API Key', /AIza[A-Za-z0-9_-]{35}/],
  ['NPM Token', /npm_[A-Za-z0-9]{36}/],
  ['Env Variable Leak', /(DATABASE_URL|DB_PASSWORD|REDIS_URL|MONGO_URI|JWT_SECRET|SESSION_SECRET|ENCRYPTION_KEY)\s*=\s*\S{8,}/],
];

// Same skips as scripts/secret-scan.sh: lockfiles and vendored modules.
const SKIP_FILE = /(^|\/)(node_modules\/|package-lock\.json$|yarn\.lock$|pnpm-lock\.yaml$)/;

const HOOK_MARKER = '# gsd-secret-scan';

// git is run with -C from node's own directory, so on Windows a git.exe
// sitting in the repository is never the one that runs.
function git(cwd, args, gitOptions = [], env = {}) {
  return execFileSync('git', ['-C', cwd, ...gitOptions, '-c', 'core.fsmonitor=false', ...args], {
    cwd: path.dirname(process.execPath),
    env: { ...process.env, ...env },
    encoding: 'latin1', // byte-preserving: content is matched as bytes
    maxBuffer: 512 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
}

/** .secretscanignore: one glob per line, `*` matches any characters including `/`. */
function loadIgnore(repoRoot) {
  let text = '';
  try { text = fs.readFileSync(path.join(repoRoot, '.secretscanignore'), 'utf8'); } catch (e) { return []; }
  return text.split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .map(glob => new RegExp('^' + glob.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$'));
}

/**
 * Parse a zero-context unified diff into added lines.
 * Headers are told from content by position: everything between a
 * `diff --git` line and the first `@@` is header, so an added content line
 * that itself starts with `++` is still content.
 */
function addedLines(diff) {
  const out = [];
  let file = null;
  let inHeader = false;
  let lineNo = 0;
  for (const raw of diff.split('\n')) {
    if (raw.startsWith('diff --git ')) { inHeader = true; file = null; continue; }
    if (inHeader) {
      if (raw.startsWith('+++ ')) file = raw.slice(4).replace(/^b\//, '').replace(/\t.*$/, '');
      if (!raw.startsWith('@@ ')) continue;
      inHeader = false;
    }
    if (raw.startsWith('@@ ')) {
      const m = /\+(\d+)/.exec(raw);
      lineNo = m ? Number(m[1]) : 0;
      continue;
    }
    if (raw.startsWith('+')) {
      // Dropping NUL bytes makes UTF-16 text matchable and stops a NUL hiding the rest of a line.
      out.push({ file, line: lineNo, text: raw.slice(1).replace(/\0/g, '') });
      lineNo++;
    }
  }
  return out;
}

/** Scan the staged index. Returns [{ file, line, label }]; the secret itself is never returned. */
function scanStaged(cwd, gitOptions = [], env = {}) {
  const repoRoot = git(cwd, ['rev-parse', '--show-toplevel'], gitOptions, env).trim();
  const diff = git(cwd, ['-c', 'core.quotePath=false', 'diff', '--cached', '--no-renames',
    '--no-ext-diff', '--no-textconv', '--text', '-U0', '--no-color'], gitOptions, env);
  const ignore = loadIgnore(repoRoot);
  const findings = [];
  for (const { file, line, text } of addedLines(diff)) {
    if (!file || SKIP_FILE.test(file) || ignore.some(re => re.test(file))) continue;
    for (const [label, re] of SECRET_PATTERNS) {
      if (re.test(text)) findings.push({ file, line, label });
    }
  }
  return findings;
}

function cmdSecretScan(cwd, options, raw) {
  if (!options.staged) error('Usage: gsd-tools secret-scan --staged');
  let findings;
  try {
    findings = scanStaged(cwd);
  } catch (e) {
    // Fail closed: a scan that could not run must not let the commit through.
    process.stderr.write(`gsd secret scan could not run: ${e.message.split('\n')[0]}\n`);
    process.exit(2);
  }
  if (findings.length === 0) {
    // Silent on a clean commit: this runs on every commit in a hardened repo.
    if (raw) output({ clean: true, findings: [] }, raw, 'clean');
    return;
  }
  process.stderr.write(findingsReport(findings) + '\n');
  process.exit(1);
}

function findingsReport(findings) {
  const lines = findings.map(f => `  ${f.file}:${f.line}  ${f.label}`);
  return `BLOCKED: possible secrets in staged changes\n${lines.join('\n')}\n` +
    'Remove the secret, or list the file in .secretscanignore if it is a known false positive.';
}

/**
 * Install the pre-commit hook in the current repository. Never overwrites a
 * hook it did not write, and never writes into a custom core.hooksPath.
 */
function installHook(cwd) {
  let hooksPath = '';
  try { hooksPath = git(cwd, ['config', '--get', 'core.hooksPath']).trim(); } catch (e) { /* unset */ }
  const toolsPath = path.resolve(__dirname, '..', 'gsd-tools.cjs');
  const hookLine = `node "${toolsPath}" secret-scan --staged || exit 1`;
  if (hooksPath) {
    return { installed: false, reason: 'custom_hooks_path', hooksPath, hookLine };
  }
  const gitDir = path.resolve(cwd, git(cwd, ['rev-parse', '--git-common-dir']).trim());
  const hookFile = path.join(gitDir, 'hooks', 'pre-commit');
  if (fs.existsSync(hookFile) && !fs.readFileSync(hookFile, 'utf8').includes(HOOK_MARKER)) {
    return { installed: false, reason: 'existing_hook', hookFile, hookLine };
  }
  fs.mkdirSync(path.dirname(hookFile), { recursive: true });
  fs.writeFileSync(hookFile,
    '#!/bin/sh\n' +
    `${HOOK_MARKER}: installed by /gsd:harden-repo --hooks. Delete this file to disable.\n` +
    `T="${toolsPath}"\n` +
    '[ -f "$T" ] || { echo "gsd secret scan is missing: $T. Reinstall GSD, or delete this hook." >&2; exit 1; }\n' +
    'exec node "$T" secret-scan --staged\n',
    { mode: 0o755 });
  fs.chmodSync(hookFile, 0o755);
  return { installed: true, hookFile };
}

module.exports = { SECRET_PATTERNS, addedLines, scanStaged, findingsReport, cmdSecretScan, installHook, HOOK_MARKER };
