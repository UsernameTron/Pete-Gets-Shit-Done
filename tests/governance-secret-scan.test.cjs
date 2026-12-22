/**
 * Governance secret-scan hook: executes the shipped template command against
 * a real staged diff, and checks that installs holding the retired (broken)
 * command are upgraded in place.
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
const IS_WINDOWS = process.platform === 'win32';

function secretScanCommand(hooksJson) {
  return hooksJson.hooks.PreToolUse
    .flatMap(e => e.hooks)
    .find(h => h.command && h.command.includes('sk-ant-')).command;
}

const RETIRED = "INPUT=$(cat); if echo \"$INPUT\" | grep -q 'git commit'; then SECRETS=$(git diff --cached --diff-filter=ACM -S 'sk-ant-\\|sk-proj-\\|ghp_\\|hf_\\|api_key\\|API_KEY\\|PRIVATE_KEY\\|SECRET_KEY\\|password' 2>/dev/null | head -5); if [ -n \"$SECRETS\" ]; then echo '{\"decision\":\"block\",\"reason\":\"BLOCKED: Possible secrets/API keys detected in staged files.\"}' >&2; exit 2; fi; fi";

describe('governance secret-scan hook', { skip: IS_WINDOWS }, () => {
  let repo;
  const command = secretScanCommand(JSON.parse(fs.readFileSync(TEMPLATE, 'utf8')));
  const run = (cmd, env = process.env) => spawnSync('sh', ['-c', cmd], {
    cwd: repo,
    env,
    input: JSON.stringify({ tool_input: { command: 'git commit -m x' } }),
    encoding: 'utf8',
  });

  beforeEach(() => {
    repo = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-secret-scan-'));
    execFileSync('git', ['init', '-q'], { cwd: repo });
  });

  afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

  test('blocks a commit with a staged API key', () => {
    fs.writeFileSync(path.join(repo, 'config.env'), 'API_KEY="abc123"\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    const r = run(command);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /BLOCKED: Possible secrets/);
  });

  test('blocks replacing a placeholder with a real key on a tracked line', () => {
    fs.writeFileSync(path.join(repo, 'config.env'), 'API_KEY="changeme"\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init'], { cwd: repo });
    fs.writeFileSync(path.join(repo, 'config.env'), 'API_KEY="9f8e7d6c5b4a"\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 2);
  });

  test('allows a commit that only removes a key line', () => {
    fs.writeFileSync(path.join(repo, 'config.env'), 'API_KEY="changeme"\nother=1\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init'], { cwd: repo });
    fs.writeFileSync(path.join(repo, 'config.env'), 'other=1\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 0);
  });

  test('blocks a secret added in a renamed file', () => {
    fs.writeFileSync(path.join(repo, 'a.txt'), 'line one\nline two\nline three\nline four\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init'], { cwd: repo });
    execFileSync('git', ['mv', 'a.txt', 'b.txt'], { cwd: repo });
    fs.appendFileSync(path.join(repo, 'b.txt'), 'password=hunter2\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 2);
  });

  test('blocks a secret in a file that replaced a symlink', () => {
    fs.symlinkSync('target', path.join(repo, 'link'));
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'init'], { cwd: repo });
    fs.unlinkSync(path.join(repo, 'link'));
    fs.writeFileSync(path.join(repo, 'link'), 'password=hunter2\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 2);
  });

  test('blocks a secret on an added line that starts with ++', () => {
    fs.writeFileSync(path.join(repo, 'notes.txt'), '++ password=hunter2\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 2);
  });

  test('blocks a secret that follows a NUL byte on the same line', () => {
    fs.writeFileSync(path.join(repo, 'blob.bin'), Buffer.from('x\0password=hunter2\n', 'binary'));
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 2);
  });

  test('blocks a secret in a UTF-16LE file', () => {
    fs.writeFileSync(path.join(repo, 'wide.txt'), Buffer.from('password=hunter2\n', 'utf16le'));
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 2);
  });

  test('blocks a secret after an invalid UTF-8 byte under a UTF-8 locale', () => {
    fs.writeFileSync(path.join(repo, 'odd.txt'), Buffer.concat([Buffer.from([0xff]), Buffer.from('password=hunter2\n')]));
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command, { ...process.env, LC_ALL: 'en_US.UTF-8', LANG: 'en_US.UTF-8' }).status, 2);
  });

  test('allows a commit with no secrets staged', () => {
    fs.writeFileSync(path.join(repo, 'notes.md'), 'hello\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(command).status, 0);
  });

  test('the retired command missed the same secret (regression reference)', () => {
    fs.writeFileSync(path.join(repo, 'config.env'), 'API_KEY="abc123"\n');
    execFileSync('git', ['add', '.'], { cwd: repo });
    assert.equal(run(RETIRED).status, 0);
  });
});

describe('secret-scan migration on reinstall', () => {
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-secret-mig-')); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('upgrades the retired stock command in place, without a duplicate', () => {
    const settingsPath = path.join(dir, 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: RETIRED }] }] },
    }));

    mergeGovernanceJson(settingsPath, TEMPLATE, 'governance hooks');

    const commands = JSON.parse(fs.readFileSync(settingsPath, 'utf8')).hooks.PreToolUse
      .flatMap(e => e.hooks).map(h => h.command);
    const fixed = secretScanCommand(JSON.parse(fs.readFileSync(TEMPLATE, 'utf8')));
    assert.ok(!commands.includes(RETIRED), 'retired command removed');
    assert.equal(commands.filter(c => c === fixed).length, 1, 'fixed command present once');
  });

  test('leaves a user-edited secret-scan command alone', () => {
    const settingsPath = path.join(dir, 'settings.json');
    const edited = RETIRED.replace('head -5', 'head -9');
    fs.writeFileSync(settingsPath, JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: edited }] }] },
    }));

    mergeGovernanceJson(settingsPath, TEMPLATE, 'governance hooks');

    const commands = JSON.parse(fs.readFileSync(settingsPath, 'utf8')).hooks.PreToolUse
      .flatMap(e => e.hooks).map(h => h.command);
    assert.ok(commands.includes(edited), 'edited command kept');
  });
});
