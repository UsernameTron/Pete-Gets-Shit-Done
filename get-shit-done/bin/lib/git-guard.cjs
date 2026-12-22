/**
 * Git guards for the governance PreToolUse hooks.
 *
 * Each hook pipes the Bash tool call to `gsd-tools git-guard <check>`. The
 * command line is split into simple commands and each `git` invocation is
 * read as git reads it: global options first, then the subcommand. So
 * `git -C dir commit` is a commit in dir, and `echo "git commit"` is not a
 * commit at all. The old hooks grepped the text for `git commit`.
 *
 * Exit 2 blocks the tool call. Anything else lets it through: a command this
 * cannot parse is never a reason to block all Bash.
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

// ponytail: a word splitter, not a shell. It knows quotes, backslashes,
// comments and command separators. It does not expand variables, globs or
// aliases, and does not look inside "$(...)" in double quotes. A full shell
// parser is the upgrade path if those gaps start to matter.
function simpleCommands(text) {
  const commands = [[]];
  let word = null;
  let quote = null;
  const endWord = () => { if (word !== null) { commands[commands.length - 1].push(word); word = null; } };
  const endCommand = () => { endWord(); if (commands[commands.length - 1].length) commands.push([]); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote === "'") {
      if (c === "'") quote = null; else word += c;
    } else if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === '\\' && '"\\$`'.includes(text[i + 1])) word += text[++i];
      else word += c;
    } else if (c === "'" || c === '"') {
      quote = c;
      if (word === null) word = '';
    } else if (c === '\\' && i + 1 < text.length) {
      i++;
      if (text[i] !== '\n') word = (word || '') + text[i];
    } else if (c === '#' && word === null) {
      while (i + 1 < text.length && text[i + 1] !== '\n') i++;
    } else if (';&|\n()`'.includes(c)) {
      endCommand();
    } else if (/\s/.test(c)) {
      endWord();
    } else {
      word = (word || '') + c;
    }
  }
  endWord();
  return commands.filter(words => words.length > 0);
}

// Words that may stand before the command they run.
const PREFIX_WORDS = new Set(['{', '!', 'if', 'then', 'else', 'elif', 'do', 'while', 'until',
  'time', 'command', 'builtin', 'exec', 'nohup', 'nice', 'sudo', 'env', 'xargs']);
// Git global options that take their value as the next word.
const VALUE_OPTIONS = new Set(['-c', '--namespace', '--super-prefix', '--config-env', '--attr-source']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);

// ponytail: a directory this cannot resolve (`-C "$REPO"`, a path that does
// not exist yet) leaves the previous directory in force, which is what the old
// hooks always checked.
function enter(dir, target) {
  if (!target) return dir;
  const expanded = target === '~' || target.startsWith('~/') ? os.homedir() + target.slice(1) : target;
  const next = path.resolve(dir, expanded);
  try { return fs.statSync(next).isDirectory() ? next : dir; } catch { return dir; }
}

/**
 * Every git invocation in a shell command line, in order:
 * { sub, args, dir, dirOptions }. dir follows `cd` and `git -C`; dirOptions
 * carries --git-dir / --work-tree so a check can ask about the same repository.
 */
function gitInvocations(text, cwd, depth = 0) {
  const found = [];
  let dir = cwd;
  for (const words of simpleCommands(text)) {
    let i = 0;
    while (i < words.length && (/^[A-Za-z_]\w*=/.test(words[i]) || PREFIX_WORDS.has(words[i]) || (i > 0 && words[i].startsWith('-')))) i++;
    const name = path.basename(words[i] || '');
    const rest = words.slice(i + 1);
    if (name === 'cd') {
      dir = enter(dir, rest.find(w => !w.startsWith('-')));
    } else if (depth < 3 && (name === 'eval' || SHELLS.has(name))) {
      const flag = rest.findIndex(w => /^-[a-z]*c$/.test(w));
      const script = name === 'eval' ? rest.join(' ') : flag === -1 ? '' : rest[flag + 1] || '';
      found.push(...gitInvocations(script, dir, depth + 1));
    } else if (name === 'git') {
      let gitDir = dir;
      const dirOptions = [];
      let j = 0;
      while (j < rest.length && rest[j].startsWith('-')) {
        const option = rest[j++];
        if (option === '-C') gitDir = enter(gitDir, rest[j++]);
        else if (option === '--git-dir' || option === '--work-tree') dirOptions.push(`${option}=${rest[j++] || ''}`);
        else if (/^--(git-dir|work-tree)=/.test(option)) dirOptions.push(option);
        else if (VALUE_OPTIONS.has(option)) j++;
      }
      if (j < rest.length) found.push({ sub: rest[j], args: rest.slice(j + 1), dir: gitDir, dirOptions });
    }
  }
  return found;
}

function git(inv, args) {
  const result = spawnSync('git', [...inv.dirOptions, ...args], {
    cwd: inv.dir, encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  });
  return { ok: result.status === 0, out: result.stdout || '' };
}

const block = (reason) => JSON.stringify({ decision: 'block', reason });

// Private at the repository root only: governance/templates/context/ is not context/.
const ROOT_PRIVATE = new Set(['state', 'context', 'outputs']);
// Private or generated wherever they sit. `.env.example` is allowed, as before.
const ANY_PRIVATE = /^(\.DS_Store|__pycache__|node_modules|\.env([^.].*)?)$/;

function isPrivatePath(file) {
  const segments = file.split('/').filter(s => s && s !== '.');
  return ROOT_PRIVATE.has(segments[0]) || segments.some(s => ANY_PRIVATE.test(s));
}

// The paths a `git add` would stage. Git is asked with --dry-run, so
// `git add -A`, `git add .` and directory pathspecs are judged by the files
// they would stage, relative to the repository root, and ignored files do not
// count. Where git cannot answer (not a repository, no such file) the
// pathspecs are judged as written.
function pathsToStage(inv) {
  const dry = git(inv, ['-c', 'core.quotePath=false', 'add', '--dry-run', ...inv.args]);
  if (dry.ok) return [...dry.out.matchAll(/^add '(.*)'$/gm)].map(m => m[1]);
  const separator = inv.args.indexOf('--');
  const specs = separator === -1 ? inv.args.filter(a => !a.startsWith('-')) : inv.args.slice(separator + 1);
  return specs.map(spec => (path.isAbsolute(spec) ? path.relative(inv.dir, spec) : spec));
}

// .git directories two or three levels below dir (find -mindepth 2 -maxdepth 3).
function nestedRepos(dir, depth = 1) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  const found = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name === '.git') { if (depth >= 2) found.push(path.join(dir, entry.name)); }
    else if (depth < 3) found.push(...nestedRepos(path.join(dir, entry.name), depth + 1));
  }
  return found;
}

// check name -> the git subcommand it guards, and a run(inv) that returns the
// text to print when the command must be blocked.
const CHECKS = {
  branch: {
    sub: 'commit',
    run(inv) {
      const current = git(inv, ['branch', '--show-current']).out.trim();
      return /^(main|master)$/.test(current)
        ? block('Do not commit directly to main/master. Create a feature branch first: git checkout -b feat/your-feature')
        : null;
    },
  },
  'private-files': {
    sub: 'add',
    run(inv) {
      const hits = pathsToStage(inv).filter(isPrivatePath);
      return hits.length > 0
        ? block(`Blocked: attempting to stage private/generated files (${hits.slice(0, 5).join(', ')}). These should be in .gitignore: state/, context/, .DS_Store, __pycache__/, .env, node_modules/, outputs/`)
        : null;
    },
  },
  docs: {
    sub: 'commit',
    run(inv) {
      const missing = ['CLAUDE.md', 'README.md', 'docs/DEVOPS-HANDOFF.md'].filter(f => !fs.existsSync(path.join(inv.dir, f)));
      return missing.length > 0 ? block(`Missing required docs: ${missing.join(' ')}. Create them before committing.`) : null;
    },
  },
  secrets: {
    sub: 'commit',
    run(inv) {
      if (!git(inv, ['rev-parse', '--git-dir']).ok) return null;
      const { scanStaged, findingsReport } = require('./secret-scan.cjs');
      try {
        const findings = scanStaged(inv.dir);
        return findings.length > 0 ? findingsReport(findings) : null;
      } catch (e) {
        // Fail closed: a scan that could not run must not let the commit through.
        return `gsd secret scan could not run: ${e.message.split('\n')[0]}`;
      }
    },
  },
  'nested-repos': {
    sub: 'add',
    run(inv) {
      return nestedRepos(inv.dir).length > 0
        ? block('WARNING: Nested .git directories found. Remove with rm -rf path/.git')
        : null;
    },
  },
  'push-clean': {
    sub: 'push',
    run(inv) {
      const dirty = git(inv, ['status', '--porcelain']).out.split('\n').filter(Boolean).length;
      return dirty > 0 ? block(`${dirty} uncommitted files. Commit before pushing.`) : null;
    },
  },
};

/**
 * Run one check against a PreToolUse payload. Returns the text to print when
 * the tool call must be blocked, or null.
 */
function guard(check, input, cwd) {
  const spec = CHECKS[check];
  if (!spec) throw new Error(`Unknown git-guard check "${check}". Available: ${Object.keys(CHECKS).join(', ')}`);
  let command = input;
  try {
    const payload = JSON.parse(input);
    command = payload && payload.tool_input && payload.tool_input.command;
  } catch { /* not JSON: guard the text itself, as the old grep did */ }
  if (typeof command !== 'string') return null;
  for (const inv of gitInvocations(command, cwd)) {
    const message = inv.sub === spec.sub ? spec.run(inv) : null;
    if (message) return message;
  }
  return null;
}

function cmdGitGuard(cwd, check) {
  let message;
  try {
    message = guard(check, fs.readFileSync(0, 'utf8'), cwd);
  } catch (e) {
    // Fail safe: a guard that broke must not block every Bash call.
    process.stderr.write(`gsd git-guard skipped: ${e.message.split('\n')[0]}\n`);
    return;
  }
  if (message) {
    process.stderr.write(message + '\n');
    process.exit(2);
  }
}

module.exports = { simpleCommands, gitInvocations, isPrivatePath, guard, cmdGitGuard, CHECKS };
