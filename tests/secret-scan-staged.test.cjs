/**
 * Staged secret scan (get-shit-done/bin/lib/secret-scan.cjs) and the git
 * pre-commit hook that `harden-repo --hooks` installs.
 *
 * Fake secrets are assembled at runtime so this file holds no literal that
 * a scanner would flag.
 */

'use strict';

const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const { addedLines, scanStaged, installHook, HOOK_MARKER } = require('../get-shit-done/bin/lib/secret-scan.cjs');

const TOOLS = path.join(__dirname, '..', 'get-shit-done', 'bin', 'gsd-tools.cjs');
const IS_WINDOWS = process.platform === 'win32';
const FAKE_KEY = 'AKIA' + 'ABCDEFGHIJKLMNOP';
const SECRET_LINE = `aws_key = "${FAKE_KEY}"\n`;

describe('staged secret scan', () => {
  let repo;
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: repo, encoding: 'utf8' });
  const write = (name, content) => fs.writeFileSync(path.join(repo, name), content);
  const commitBaseline = () => { write('base.txt', 'one\ntwo\nthree\nfour\n'); git('add', '.'); git('commit', '-qm', 'init'); };

  beforeEach(() => {
    repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-staged-scan-')));
    git('init', '-q');
  });
  afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

  test('finds a staged secret and reports file, line and label, never the value', () => {
    write('cfg.txt', 'first\n' + SECRET_LINE);
    git('add', '.');
    const findings = scanStaged(repo);
    assert.deepEqual(findings, [{ file: 'cfg.txt', line: 2, label: 'AWS Access Key' }]);
    assert.ok(!JSON.stringify(findings).includes(FAKE_KEY));
  });

  test('clean staged changes produce no findings', () => {
    write('notes.md', 'the word password alone is not a secret\n');
    git('add', '.');
    assert.deepEqual(scanStaged(repo), []);
  });

  test('ignores removed lines', () => {
    write('cfg.txt', SECRET_LINE + 'keep\n');
    git('add', '.');
    git('commit', '-qm', 'has key', '--no-verify');
    write('cfg.txt', 'keep\n');
    git('add', '.');
    assert.deepEqual(scanStaged(repo), []);
  });

  test('finds a secret added to a renamed file', () => {
    commitBaseline();
    git('mv', 'base.txt', 'moved.txt');
    fs.appendFileSync(path.join(repo, 'moved.txt'), SECRET_LINE);
    git('add', '.');
    assert.equal(scanStaged(repo)[0].file, 'moved.txt');
  });

  test('finds a secret on an added line that starts with ++', () => {
    write('notes.txt', '++ ' + SECRET_LINE);
    git('add', '.');
    assert.equal(scanStaged(repo).length, 1);
  });

  test('finds a secret in a UTF-16LE file and after a NUL byte', () => {
    fs.writeFileSync(path.join(repo, 'wide.txt'), Buffer.from(SECRET_LINE, 'utf16le'));
    fs.writeFileSync(path.join(repo, 'blob.bin'), Buffer.concat([Buffer.from([0x78, 0x00, 0xff]), Buffer.from(SECRET_LINE)]));
    git('add', '.');
    assert.deepEqual(scanStaged(repo).map(f => f.file).sort(), ['blob.bin', 'wide.txt']);
  });

  test('honors .secretscanignore globs and skips lockfiles', () => {
    fs.mkdirSync(path.join(repo, 'docs'));
    write('docs/example.md', SECRET_LINE);
    write('package-lock.json', SECRET_LINE);
    write('.secretscanignore', '# examples\ndocs/*.md\n');
    git('add', '.');
    assert.deepEqual(scanStaged(repo), []);
  });

  test('addedLines keeps header lines out of the content', () => {
    const diff = 'diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -0,0 +5,2 @@\n+one\n+two\n';
    assert.deepEqual(addedLines(diff), [{ file: 'x', line: 5, text: 'one' }, { file: 'x', line: 6, text: 'two' }]);
  });

  test('CLI exits 1 with the finding on stderr, 0 and silent when clean, 2 outside a repo', () => {
    const cli = (cwd) => spawnSync(process.execPath, [TOOLS, 'secret-scan', '--staged'], { cwd, encoding: 'utf8' });
    write('ok.txt', 'fine\n');
    git('add', '.');
    const clean = cli(repo);
    assert.equal(clean.status, 0);
    assert.equal(clean.stdout + clean.stderr, '');

    write('cfg.txt', SECRET_LINE);
    git('add', '.');
    const blocked = cli(repo);
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /cfg\.txt:1 {2}AWS Access Key/);
    assert.ok(!blocked.stderr.includes(FAKE_KEY));

    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-not-a-repo-'));
    try {
      assert.equal(cli(outside).status, 2, 'a scan that cannot run fails closed');
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  describe('pre-commit hook', { skip: IS_WINDOWS }, () => {
    const commit = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', ...args], { cwd: repo, encoding: 'utf8' });

    test('installs once, is idempotent, and blocks commit, commit -a and pathspec commits', () => {
      commitBaseline();
      const first = installHook(repo);
      assert.equal(first.installed, true);
      assert.ok(fs.readFileSync(first.hookFile, 'utf8').includes(HOOK_MARKER));
      assert.equal(installHook(repo).installed, true, 'reinstall over its own hook');

      fs.appendFileSync(path.join(repo, 'base.txt'), SECRET_LINE);
      assert.equal(commit('-qam', 'dash a').status, 1, 'git commit -a is scanned');
      assert.equal(commit('-qm', 'pathspec', '--', 'base.txt').status, 1, 'pathspec commit is scanned');
      git('add', '.');
      assert.equal(commit('-qm', 'staged').status, 1, 'staged commit is scanned');

      git('checkout', '-q', 'HEAD', '--', 'base.txt');
      write('fine.txt', 'ok\n');
      git('add', '.');
      assert.equal(commit('-qm', 'clean').status, 0, 'clean commit goes through');
    });

    test('does not overwrite a hook it did not write', () => {
      const hookFile = path.join(repo, '.git', 'hooks', 'pre-commit');
      fs.mkdirSync(path.dirname(hookFile), { recursive: true });
      fs.writeFileSync(hookFile, '#!/bin/sh\necho mine\n');
      const result = installHook(repo);
      assert.equal(result.installed, false);
      assert.equal(result.reason, 'existing_hook');
      assert.match(result.hookLine, /secret-scan --staged/);
      assert.equal(fs.readFileSync(hookFile, 'utf8'), '#!/bin/sh\necho mine\n');
    });

    test('does not write into a custom core.hooksPath', () => {
      git('config', 'core.hooksPath', path.join(repo, 'custom-hooks'));
      const result = installHook(repo);
      assert.equal(result.installed, false);
      assert.equal(result.reason, 'custom_hooks_path');
      assert.ok(!fs.existsSync(path.join(repo, 'custom-hooks')));
    });

    test('scans the linked worktree it runs in, not the main worktree', () => {
      commitBaseline();
      installHook(repo);
      const wt = repo + '-wt';
      git('worktree', 'add', '-q', wt, '-b', 'side');
      try {
        fs.appendFileSync(path.join(wt, 'base.txt'), SECRET_LINE);
        const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'in worktree'], { cwd: wt, encoding: 'utf8' });
        assert.equal(r.status, 1, 'a secret staged in the worktree is blocked');
        assert.match(r.stderr, /base\.txt/);
      } finally {
        fs.rmSync(wt, { recursive: true, force: true });
      }
    });

    test('scans and hooks a repo nested under a .planning project, not the parent', () => {
      commitBaseline();
      fs.mkdirSync(path.join(repo, '.planning'));
      const inner = path.join(repo, 'inner');
      fs.mkdirSync(inner);
      const igit = (...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: inner, encoding: 'utf8' });
      igit('init', '-q');
      const hook = spawnSync(process.execPath, [TOOLS, 'harden-repo', '--hooks'], { cwd: inner, encoding: 'utf8' });
      assert.equal(fs.realpathSync(JSON.parse(hook.stdout).hookFile), path.join(inner, '.git', 'hooks', 'pre-commit'));
      assert.ok(!fs.existsSync(path.join(repo, '.git', 'hooks', 'pre-commit')), 'parent repo is not hooked');

      fs.writeFileSync(path.join(inner, 'cfg.txt'), SECRET_LINE);
      igit('add', '.');
      assert.equal(igit('commit', '-qm', 'inner').status, 1, 'a secret staged in the nested repo is blocked');
    });

    test('harden-repo --hooks installs the hook through the CLI', () => {
      const r = spawnSync(process.execPath, [TOOLS, 'harden-repo', '--hooks'], { cwd: repo, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      assert.equal(JSON.parse(r.stdout).installed, true);
      assert.ok(fs.existsSync(path.join(repo, '.git', 'hooks', 'pre-commit')));
    });
  });
});
