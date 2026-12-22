/**
 * Governance secret-scan hook: executes the shipped template command against
 * a real staged diff, and checks that installs holding a retired stock
 * command are upgraded in place.
 *
 * The hook calls the git guard (gsd-tools git-guard secrets), which runs the
 * shared scanner; the scanner's own diff handling is covered in secret-scan-staged.test.cjs.
 * Fake secrets are assembled at runtime so this file holds no literal that
 * a scanner would flag.
 */

'use strict';

process.env.GSD_TEST_MODE = '1';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const { mergeGovernanceJson } = require('../bin/lib/governance');

const TEMPLATE = path.join(__dirname, '..', 'governance', 'templates', 'global', 'settings-hooks.json');
const PAYLOAD = path.join(__dirname, '..', 'get-shit-done');
const IS_WINDOWS = process.platform === 'win32';
const SECRET_LINE = `aws_key = "${'AKIA' + 'ABCDEFGHIJKLMNOP'}"\n`;

function secretScanCommand(hooksJson) {
  return hooksJson.hooks.PreToolUse
    .flatMap(e => e.hooks)
    .find(h => h.command && h.command.includes('git-guard secrets')).command;
}

// The stock commands shipped before the hook called the git guard.
const RETIRED = [
  "INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git commit' && git rev-parse --git-dir >/dev/null 2>&1; then T=\"${CLAUDE_CONFIG_DIR:-$HOME/.claude}/get-shit-done/bin/gsd-tools.cjs\"; [ -f \"$T\" ] || T=\"${CLAUDE_PROJECT_DIR:-.}/.claude/get-shit-done/bin/gsd-tools.cjs\"; [ -f \"$T\" ] || { echo \"BLOCKED: gsd secret scan is not installed. Reinstall GSD, or remove this hook from settings.json.\" >&2; exit 2; }; node \"$T\" secret-scan --staged >&2 || exit 2; fi",
  "INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git commit'; then SECRETS=$(git diff --cached --diff-filter=ACM -S 'sk-ant-\\|sk-proj-\\|ghp_\\|hf_\\|api_key\\|API_KEY\\|PRIVATE_KEY\\|SECRET_KEY\\|password' 2>/dev/null | head -5); if [ -n \"$SECRETS\" ]; then echo '{\"decision\":\"block\",\"reason\":\"BLOCKED: Possible secrets/API keys detected in staged files.\"}' >&2; exit 2; fi; fi",
  "INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git commit'; then SECRETS=$(git diff --cached --no-renames --no-ext-diff --no-textconv --text -U0 --no-color 2>/dev/null | LC_ALL=C tr -d '\\000' | LC_ALL=C awk '/^diff --git /{h=1;next} /^@@ /{h=0;next} !h && /^[+]/' | LC_ALL=C grep -aE 'sk-ant-|sk-proj-|ghp_|hf_|api_key|API_KEY|PRIVATE_KEY|SECRET_KEY|password' | head -5); if [ -n \"$SECRETS\" ]; then echo '{\"decision\":\"block\",\"reason\":\"BLOCKED: Possible secrets/API keys detected in staged files.\"}' >&2; exit 2; fi; fi",
];

describe('governance secret-scan hook', { skip: IS_WINDOWS }, () => {
  let repo;
  let home;
  const command = secretScanCommand(JSON.parse(fs.readFileSync(TEMPLATE, 'utf8')));
  const run = (toolCommand = 'git commit -m x', cwd = repo) => {
    const env = { ...process.env, HOME: home };
    delete env.CLAUDE_CONFIG_DIR;
    delete env.CLAUDE_PROJECT_DIR;
    return spawnSync('sh', ['-c', command], {
      cwd,
      env,
      input: JSON.stringify({ tool_input: { command: toolCommand } }),
      encoding: 'utf8',
    });
  };
  const stage = (name, content) => {
    fs.writeFileSync(path.join(repo, name), content);
    execFileSync('git', ['add', '.'], { cwd: repo });
  };

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-secret-scan-'));
    execFileSync('git', ['init', '-q'], { cwd: repo });
    // A home whose install is this checkout's payload.
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-secret-home-'));
    fs.mkdirSync(path.join(home, '.claude'));
    fs.symlinkSync(PAYLOAD, path.join(home, '.claude', 'get-shit-done'));
  });

  afterEach(() => {
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(home, { recursive: true, force: true });
  });

  test('blocks a commit with a staged secret and names the file, not the value', () => {
    stage('config.env', SECRET_LINE);
    const r = run();
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /BLOCKED: possible secrets/);
    assert.match(r.stderr, /config\.env:1\s+AWS Access Key/);
    assert.ok(!r.stderr.includes('AKIA'));
  });

  test('allows a commit with no secrets staged', () => {
    stage('notes.md', 'hello\n');
    assert.equal(run().status, 0);
  });

  test('allows docs that only name a credential word', () => {
    stage('README.md', 'Set API_KEY in your shell. The password field is required.\n');
    const r = run();
    assert.equal(r.status, 0, r.stderr);
  });

  test('honors .secretscanignore', () => {
    fs.writeFileSync(path.join(repo, '.secretscanignore'), 'fixtures/*\n');
    fs.mkdirSync(path.join(repo, 'fixtures'));
    stage(path.join('fixtures', 'fake.env'), SECRET_LINE);
    const r = run();
    assert.equal(r.status, 0, r.stderr);
  });

  test('ignores Bash commands that are not a commit', () => {
    stage('config.env', SECRET_LINE);
    assert.equal(run('git status').status, 0);
  });

  test('allows a commit command run outside a git repository', () => {
    const r = run('git commit -m x', home);
    assert.equal(r.status, 0, r.stderr);
  });

  test('blocks, with the reason, when the scanner is not installed', () => {
    fs.rmSync(path.join(home, '.claude'), { recursive: true, force: true });
    stage('notes.md', 'hello\n');
    const r = run();
    assert.equal(r.status, 2);
    assert.match(r.stderr, /gsd git guard is not installed/);
  });

  test('falls back to a project-local install', () => {
    fs.rmSync(path.join(home, '.claude'), { recursive: true, force: true });
    fs.mkdirSync(path.join(repo, '.claude'));
    fs.symlinkSync(PAYLOAD, path.join(repo, '.claude', 'get-shit-done'));
    fs.writeFileSync(path.join(repo, '.secretscanignore'), '.claude/*\n');
    stage('config.env', SECRET_LINE);
    const r = run();
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /config\.env:1\s+AWS Access Key/);
  });

  test('finds the scanner under CLAUDE_CONFIG_DIR when it is set', () => {
    stage('config.env', SECRET_LINE);
    const r = spawnSync('sh', ['-c', command], {
      cwd: repo,
      env: { ...process.env, HOME: repo, CLAUDE_CONFIG_DIR: path.join(home, '.claude'), CLAUDE_PROJECT_DIR: '' },
      input: JSON.stringify({ tool_input: { command: 'git commit -m x' } }),
      encoding: 'utf8',
    });
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /AWS Access Key/);
  });
});

describe('secret-scan migration on reinstall', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-secret-mig-')); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  const merge = (command) => {
    const settingsPath = path.join(dir, 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command }] }] },
    }));
    mergeGovernanceJson(settingsPath, TEMPLATE, 'governance hooks');
    return JSON.parse(fs.readFileSync(settingsPath, 'utf8')).hooks.PreToolUse
      .flatMap(e => e.hooks).map(h => h.command);
  };

  RETIRED.forEach((retired, i) => {
    test(`upgrades retired stock command ${i + 1} to the template command, without a duplicate`, () => {
      const commands = merge(retired);
      const current = secretScanCommand(JSON.parse(fs.readFileSync(TEMPLATE, 'utf8')));
      assert.ok(!commands.includes(retired), 'retired command removed');
      assert.equal(commands.filter(c => c === current).length, 1, 'template command present once');
      assert.equal(commands.filter(c => c.includes('SECRETS=')).length, 0, 'no old scan left');
    });

    test(`leaves an edited copy of retired command ${i + 1} alone`, () => {
      const edited = retired.replace('git commit', 'git  commit');
      assert.ok(merge(edited).includes(edited), 'edited command kept');
    });
  });
});
