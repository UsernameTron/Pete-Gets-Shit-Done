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
// aliases. A full shell parser is the upgrade path if those gaps start to
// matter.
//
// Returns the simple commands as word lists, with the strings '(' and ')'
// between them where a subshell opens and closes. `.substitutions` holds the
// bodies of "$(...)" and backticks found inside double quotes.
function simpleCommands(text) {
  const commands = [];
  commands.substitutions = [];
  let current = [];
  let word = null;
  let quote = null;
  const endWord = () => { if (word !== null) { current.push(word); word = null; } };
  const endCommand = () => { endWord(); if (current.length) { commands.push(current); current = []; } };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote === "'") {
      if (c === "'") quote = null; else word += c;
    } else if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === '\\' && '"\\$`'.includes(text[i + 1])) word += text[++i];
      else if (c === '`' || (c === '$' && text[i + 1] === '(')) {
        // Command substitution runs even inside double quotes: keep its body.
        const start = c === '`' ? i + 1 : i + 2;
        let end = start;
        if (c === '`') {
          end = text.indexOf('`', start);
        } else {
          for (let open = 1; end < text.length; end++) {
            if (text[end] === '(') open++;
            else if (text[end] === ')' && --open === 0) break;
          }
        }
        if (end === -1 || end > text.length) end = text.length;
        commands.substitutions.push(text.slice(start, end));
        word += text.slice(i, end + 1);
        i = end;
      } else word += c;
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
      if (c === '(' || c === ')') commands.push(c);
    } else if (/\s/.test(c)) {
      endWord();
    } else {
      word = (word || '') + c;
    }
  }
  endCommand();
  // A quote still open at the end (an apostrophe in a heredoc body, say) has
  // swallowed whatever followed it.
  commands.unterminated = quote !== null;
  return commands;
}

// Words that may stand before the command they run.
const PREFIX_WORDS = new Set(['{', '!', 'if', 'then', 'else', 'elif', 'do', 'while', 'until',
  'time', 'command', 'builtin', 'exec', 'nohup', 'nice', 'sudo', 'env', 'xargs']);
// Git global options that take their value as the next word.
// Environment assignments that point git at another repository.
const GIT_ENV = /^(GIT_DIR|GIT_WORK_TREE|GIT_INDEX_FILE)=(.*)$/s;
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
 * { sub, args, dir, dirOptions, env }. dir follows `cd` and `git -C`;
 * dirOptions and env carry --git-dir / --work-tree / GIT_DIR and friends so a
 * check can ask about the same repository.
 *
 * It errs towards finding an invocation: any word `git` in a simple command
 * starts one, so `timeout 5 git commit` and `sudo -u me git commit` count.
 * The cost is a false positive where `git` is only an argument (`grep git
 * commit`); echo and printf are exempt.
 */
function gitInvocations(text, cwd, depth = 0) {
  const found = [];
  let dir = cwd;
  const subshells = [];
  const commands = simpleCommands(text);
  let unterminated = commands.unterminated;
  const nested = (script, at) => {
    const inner = gitInvocations(script, at, depth + 1);
    unterminated = unterminated || inner.unterminated;
    found.push(...inner);
  };
  for (const words of commands) {
    // A `cd` inside ( ... ) ends with the subshell.
    if (words === '(') { subshells.push(dir); continue; }
    if (words === ')') { if (subshells.length) dir = subshells.pop(); continue; }
    let i = 0;
    while (i < words.length && (/^[A-Za-z_]\w*=/.test(words[i]) || PREFIX_WORDS.has(words[i]) || (i > 0 && words[i].startsWith('-')))) i++;
    let name = path.basename(words[i] || '');
    if (name !== 'cd' && name !== 'echo' && name !== 'printf') {
      // Look past wrappers for everything that may run, rather than picking
      // one reading: the script of every shell word that is given one (-c),
      // whatever eval is handed, and git itself. NAME=value is none of these.
      const base = (w) => (/^[A-Za-z_]\w*=/.test(w) ? '' : path.basename(w));
      if (depth < 3) {
        words.forEach((w, k) => {
          if (k < i) return;
          if (base(w) === 'eval') nested(words.slice(k + 1).join(' '), dir);
          if (!SHELLS.has(base(w))) return;
          const flag = words.findIndex((f, m) => m > k && /^-[a-z]*c$/.test(f));
          if (flag !== -1) nested(words[flag + 1] || '', dir);
        });
      }
      const gitAt = words.findIndex((w, k) => k >= i && base(w) === 'git');
      if (gitAt !== -1) i = gitAt;
      name = gitAt !== -1 ? 'git' : '';
    }
    const rest = words.slice(i + 1);
    if (name === 'cd') {
      dir = enter(dir, rest.find(w => !w.startsWith('-')));
    } else if (name === 'git') {
      const env = {};
      for (const w of words.slice(0, i)) {
        const assignment = GIT_ENV.exec(w);
        if (assignment) env[assignment[1]] = assignment[2];
      }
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
      if (j < rest.length) found.push({ sub: rest[j], args: rest.slice(j + 1), dir: gitDir, dirOptions, env });
    }
  }
  if (depth < 3) {
    for (const body of commands.substitutions) nested(body, dir);
  }
  found.unterminated = unterminated;
  return found;
}

// The guard runs git before the user has approved anything, possibly in a
// repository it was just pointed at. Nothing that repository's config names
// may run: no fsmonitor program, no hooks, no filter drivers, and no look
// inside submodule work trees (their config is not covered here).
const SAFE_GIT = ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'diff.ignoreSubmodules=dirty'];

function spawnGit(inv, args, config = {}) {
  return spawnSync('git', [...inv.dirOptions, ...SAFE_GIT, ...args], {
    cwd: inv.dir, encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
    env: { ...process.env, ...inv.env, ...config, GIT_OPTIONAL_LOCKS: '0', GIT_EDITOR: 'false' },
  });
}

// Config overrides that switch off every filter driver the repository
// configures. They go through GIT_CONFIG_KEY_n / GIT_CONFIG_VALUE_n, which
// keep key and value apart, so a driver named `a=b` cannot be misread as it
// would be in `-c key=value`. Reading config runs nothing. ponytail: with the
// drivers off, a filtered file whose stat data is stale (an LFS file just
// touched) can read as modified to the push guard; refresh the index
// (`git status`) and push again.
function filterOverrides(inv) {
  if (!inv.filterOverrides) {
    const listed = spawnGit(inv, ['config', '--name-only', '-z', '--get-regexp', '^filter\\..*\\.(clean|smudge|process)$']);
    const drivers = new Set((listed.stdout || '').split('\0').filter(Boolean)
      .map(key => key.slice('filter.'.length, key.lastIndexOf('.'))));
    const config = {};
    let n = 0;
    for (const d of drivers) {
      for (const [setting, value] of [['clean', ''], ['smudge', ''], ['process', ''], ['required', 'false']]) {
        config[`GIT_CONFIG_KEY_${n}`] = `filter.${d}.${setting}`;
        config[`GIT_CONFIG_VALUE_${n}`] = value;
        n++;
      }
    }
    if (n > 0) config.GIT_CONFIG_COUNT = String(n);
    inv.filterOverrides = config;
  }
  return inv.filterOverrides;
}

function git(inv, args) {
  const result = spawnGit(inv, args, filterOverrides(inv));
  return { ok: result.status === 0, status: result.status, out: result.stdout || '' };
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
  const separator = inv.args.indexOf('--');
  const options = separator === -1 ? inv.args : inv.args.slice(0, separator);
  // The dry run must stay dry: drop --no-dry-run (and its abbreviations), and
  // do not start an interactive, patch or editor session at all.
  const interactive = options.some(a => /^(-[A-Za-z]*[ipe]|--inter|--pat(c|ch)?(=|$)|--e)/.test(a));
  if (!interactive) {
    const args = inv.args.filter((a, k) => !((separator === -1 || k < separator) && /^--no-d/.test(a)));
    const dry = git(inv, ['-c', 'core.quotePath=false', 'add', '--dry-run', ...args]);
    if (dry.ok) return [...dry.out.matchAll(/^add '(.*)'$/gm)].map(m => m[1]);
  }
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
      // The docs live at the repository root, wherever the commit is run from.
      const top = git(inv, ['rev-parse', '--show-toplevel']);
      const base = top.ok && top.out.trim() ? top.out.trim() : inv.dir;
      const missing = ['CLAUDE.md', 'README.md', 'docs/DEVOPS-HANDOFF.md'].filter(f => !fs.existsSync(path.join(base, f)));
      return missing.length > 0 ? block(`Missing required docs: ${missing.join(' ')}. Create them before committing.`) : null;
    },
  },
  secrets: {
    sub: 'commit',
    run(inv) {
      const probe = git(inv, ['rev-parse', '--git-dir']);
      if (!probe.ok) {
        // "Not a repository" (128) with no repository named: nothing to scan.
        // Anything else (a --git-dir or GIT_DIR that did not resolve, a
        // timeout) must not let the commit through unscanned.
        const named = inv.dirOptions.length > 0 || Object.keys(inv.env).length > 0;
        return named || probe.status !== 128
          ? 'BLOCKED: gsd secret scan could not resolve the repository this commit targets. Use a literal path.'
          : null;
      }
      try {
        const { scanStaged, findingsReport } = require('./secret-scan.cjs');
        // Scan the repository the commit targets, not just the directory.
        const findings = scanStaged(inv.dir, inv.dirOptions, inv.env);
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
      const dirty = git(inv, ['status', '--porcelain', '--ignore-submodules=dirty']).out.split('\n').filter(Boolean).length;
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
  const invocations = gitInvocations(command, cwd);
  for (const inv of invocations) {
    const message = inv.sub === spec.sub ? spec.run(inv) : null;
    if (message) return message;
  }
  // Text this splitter cannot be trusted on (a quote left open, a heredoc
  // body) is checked as the old hooks checked everything: if it mentions git
  // and the subcommand, run the check in the current directory.
  if ((invocations.unterminated || command.includes('<<')) && new RegExp(`git[\\s\\S]*${spec.sub}`).test(command)) {
    if (check === 'private-files') {
      // No argument list to trust: judge every path-like token in the text.
      const hits = command.split(/[\s'"=;&|()<>`]+/).filter(t => t && !t.startsWith('-') && isPrivatePath(t));
      if (hits.length > 0) return block(`Blocked: attempting to stage private/generated files (${hits.slice(0, 5).join(', ')}).`);
    }
    // Worst case for the add: everything that could be staged from here.
    const worstAdd = /(\s-[A-Za-z]*f|--force)/.test(command) ? ['-A', '-f'] : ['-A'];
    return spec.run({ sub: spec.sub, args: check === 'private-files' ? worstAdd : [], dir: cwd, dirOptions: [], env: {} });
  }
  return null;
}

function cmdGitGuard(cwd, check) {
  let message;
  try {
    message = guard(check, fs.readFileSync(0, 'utf8'), cwd);
  } catch (e) {
    // The secret scan fails closed, as it always has. Every other guard fails
    // safe: a guard that broke must not block every Bash call.
    if (check === 'secrets') {
      process.stderr.write(`gsd secret scan could not run: ${e.message.split('\n')[0]}\n`);
      process.exit(2);
    }
    process.stderr.write(`gsd git-guard skipped: ${e.message.split('\n')[0]}\n`);
    return;
  }
  if (message) {
    process.stderr.write(message + '\n');
    process.exit(2);
  }
}

module.exports = { simpleCommands, gitInvocations, isPrivatePath, guard, cmdGitGuard, CHECKS };
