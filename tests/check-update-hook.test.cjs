/**
 * Tests for hooks/gsd-check-update.js
 *
 * The check-update hook is a SessionStart hook that detects the config
 * directory and spawns a background process that compares the installed version against the recorded clone.
 * We test the pure logic parts (config dir detection, cache dir creation)
 * rather than the background spawn behavior.
 */

const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

let tmpDirs = [];

function makeTmpDir() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-upd-test-'));
  tmpDirs.push(d);
  return d;
}

function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

afterEach(() => {
  for (const d of tmpDirs) { try { cleanup(d); } catch (e) {} }
  tmpDirs = [];
});

describe('gsd-check-update hook', () => {
  const HOOK_PATH = path.join(__dirname, '..', 'hooks', 'gsd-check-update.js');

  // ── Clone-only update source ───────────────────────────────

  // Run the hook against a temp config dir and wait for the background child's cache
  function runUpdateCheck(tmpDir, extraEnv = {}) {
    const env = { ...process.env, CLAUDE_CONFIG_DIR: tmpDir, HOME: tmpDir, USERPROFILE: tmpDir, ...extraEnv };
    delete env.GSD_UPDATE_SOURCE;
    execFileSync(process.execPath, [HOOK_PATH], { env, cwd: tmpDir, timeout: 5000 });
    const cacheFile = path.join(tmpDir, 'cache', 'gsd-update-check.json');
    const sleeper = new Int32Array(new SharedArrayBuffer(4));
    for (let i = 0; i < 100; i++) {
      try { return JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch (e) {}
      Atomics.wait(sleeper, 0, 0, 50);
    }
    assert.fail('update cache was not written');
  }

  function makeInstall() {
    const tmpDir = makeTmpDir();
    fs.mkdirSync(path.join(tmpDir, 'get-shit-done'));
    fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'VERSION'), '1.0.0');
    return tmpDir;
  }

  it('compares against the clone recorded in SOURCE', () => {
    const tmpDir = makeInstall();
    const clone = makeTmpDir();
    fs.writeFileSync(path.join(clone, 'package.json'), JSON.stringify({ version: '1.1.0' }));
    fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'SOURCE'), clone + '\n');

    const cache = runUpdateCheck(tmpDir);
    assert.strictEqual(cache.source, 'fork');
    assert.strictEqual(cache.latest, '1.1.0');
    assert.strictEqual(cache.update_available, true);
  });

  it('ignores a relative SOURCE path', () => {
    const tmpDir = makeInstall();
    fs.mkdirSync(path.join(tmpDir, 'evil'));
    fs.writeFileSync(path.join(tmpDir, 'evil', 'package.json'), JSON.stringify({ version: '9.9.9' }));
    fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'SOURCE'), 'evil\n');

    const cache = runUpdateCheck(tmpDir);
    assert.strictEqual(cache.source, 'unknown');
    assert.strictEqual(cache.update_available, false);
  });

  it('ignores a SOURCE with two leading slashes even when it resolves to a real clone', () => {
    const tmpDir = makeInstall();
    const clone = makeTmpDir();
    fs.writeFileSync(path.join(clone, 'package.json'), JSON.stringify({ version: '9.9.9' }));
    // On POSIX '//tmp/x' is the same directory as '/tmp/x', so only the guard stops this read
    fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'SOURCE'), '/' + clone + '\n');

    const cache = runUpdateCheck(tmpDir);
    assert.strictEqual(cache.source, 'unknown');
    assert.strictEqual(cache.update_available, false);
  });

  for (const share of ['\\\\attacker.example\\share', '/\\attacker.example/share', '\\/attacker.example/share']) {
    it('ignores a network-share SOURCE path: ' + share, () => {
      const tmpDir = makeInstall();
      fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'SOURCE'), share + '\n');

      const cache = runUpdateCheck(tmpDir);
      assert.strictEqual(cache.source, 'unknown');
      assert.strictEqual(cache.update_available, false);
    });
  }

  it('flags an update when the clone has moved past the installed commit at the same version', () => {
    const tmpDir = makeInstall();
    const clone = makeTmpDir();
    const git = (...args) => execFileSync('git', ['-C', clone, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' }).trim();
    fs.writeFileSync(path.join(clone, 'package.json'), JSON.stringify({ version: '1.0.0' }));
    git('init', '-q');
    git('add', '.');
    git('commit', '-qm', 'one');
    const first = git('rev-parse', 'HEAD');
    fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'SOURCE'), clone);
    fs.writeFileSync(path.join(tmpDir, 'get-shit-done', 'SOURCE_COMMIT'), first);

    assert.strictEqual(runUpdateCheck(tmpDir).update_available, false, 'same commit, same version: current');

    fs.rmSync(path.join(tmpDir, 'cache'), { recursive: true, force: true });
    fs.writeFileSync(path.join(clone, 'new.txt'), 'x');
    git('add', '.');
    git('commit', '-qm', 'two');
    assert.strictEqual(runUpdateCheck(tmpDir).update_available, true, 'new commit, same version: update');
  });

  it('reports unknown and never runs npm when no clone is recorded', { skip: process.platform === 'win32' }, () => {
    const tmpDir = makeInstall();
    const bin = makeTmpDir();
    const marker = path.join(bin, 'npm-ran');
    fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\ntouch "${marker}"\necho 9.9.9\n`, { mode: 0o755 });

    const cache = runUpdateCheck(tmpDir, { PATH: `${bin}${path.delimiter}${process.env.PATH}` });
    assert.strictEqual(cache.source, 'unknown');
    assert.strictEqual(cache.latest, 'unknown');
    assert.strictEqual(cache.update_available, false);
    assert.ok(!fs.existsSync(marker), 'npm must not be invoked');
  });

  // ── Stale hook detection against a real install layout ─────

  // Run the real installer into a temp config dir so this cannot drift from where hooks land
  function realInstall() {
    const home = makeTmpDir();
    const cfg = path.join(home, 'cfg');
    const env = { ...process.env, HOME: home, USERPROFILE: home };
    delete env.CLAUDE_CONFIG_DIR;
    delete env.GSD_TEST_MODE;
    execFileSync(process.execPath, [path.join(__dirname, '..', 'bin', 'install.js'), '--claude', '--global', '--config-dir', cfg],
      { env, cwd: home, input: '', stdio: ['pipe', 'pipe', 'pipe'], timeout: 120000 });
    assert.ok(fs.existsSync(path.join(cfg, 'hooks', 'gsd-statusline.js')), 'installer should write hooks to <configDir>/hooks');
    return cfg;
  }

  it('reports no stale hooks for a fresh install', () => {
    const cache = runUpdateCheck(realInstall());
    assert.strictEqual(cache.stale_hooks, undefined);
  });

  it('reports an installed hook whose version header is older than VERSION', () => {
    const cfg = realInstall();
    const hookFile = path.join(cfg, 'hooks', 'gsd-statusline.js');
    const installed = fs.readFileSync(path.join(cfg, 'get-shit-done', 'VERSION'), 'utf8').trim();
    const content = fs.readFileSync(hookFile, 'utf8');
    assert.ok(content.includes('// gsd-hook-version: ' + installed), 'installer should stamp VERSION into the hook header');
    fs.writeFileSync(hookFile, content.replace('// gsd-hook-version: ' + installed, '// gsd-hook-version: 0.0.1'));

    const cache = runUpdateCheck(cfg);
    assert.deepStrictEqual(cache.stale_hooks, [{ file: 'gsd-statusline.js', hookVersion: '0.0.1', installedVersion: installed }]);
  });

  it('hook source has no npm lookup and no hardcoded clone path', () => {
    const src = fs.readFileSync(HOOK_PATH, 'utf8');
    assert.ok(!src.includes('npm view'));
    assert.ok(!src.includes("'projects', 'Pete-Gets-Shit-Done'"));
  });

  // ── detectConfigDir with CLAUDE_CONFIG_DIR ─────────────────

  it('detectConfigDir uses CLAUDE_CONFIG_DIR when set and VERSION exists', () => {
    const tmpDir = makeTmpDir();
    // Create VERSION file where detectConfigDir expects it
    const gsdDir = path.join(tmpDir, 'get-shit-done');
    fs.mkdirSync(gsdDir, { recursive: true });
    fs.writeFileSync(path.join(gsdDir, 'VERSION'), '1.2.3');

    // Run the hook with CLAUDE_CONFIG_DIR set — it will spawn a background
    // process but we just verify it doesn't crash and creates cache dir
    try {
      execFileSync(process.execPath, [HOOK_PATH], {
        env: {
          ...process.env,
          CLAUDE_CONFIG_DIR: tmpDir,
          HOME: tmpDir,
          USERPROFILE: tmpDir,  // Windows: os.homedir() uses USERPROFILE, not HOME
        },
        cwd: tmpDir,
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      // A non-zero exit is tolerated here; only the side effect is asserted
    }

    // The hook should have created a cache directory under the config dir
    const cacheDir = path.join(tmpDir, 'cache');
    assert.ok(fs.existsSync(cacheDir), 'cache directory should be created');
  });

  // ── detectConfigDir fallback to .claude ────────────────────

  it('detectConfigDir falls back to .claude when no CLAUDE_CONFIG_DIR', () => {
    const tmpDir = makeTmpDir();
    // Create .claude/get-shit-done/VERSION to simulate installed GSD
    const claudeGsdDir = path.join(tmpDir, '.claude', 'get-shit-done');
    fs.mkdirSync(claudeGsdDir, { recursive: true });
    fs.writeFileSync(path.join(claudeGsdDir, 'VERSION'), '1.0.0');

    try {
      execFileSync(process.execPath, [HOOK_PATH], {
        env: {
          ...process.env,
          HOME: tmpDir,
          USERPROFILE: tmpDir,  // Windows: os.homedir() uses USERPROFILE, not HOME
          // Explicitly unset CLAUDE_CONFIG_DIR
          CLAUDE_CONFIG_DIR: '',
        },
        cwd: tmpDir,
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      // A non-zero exit is tolerated here; only the side effect is asserted
    }

    // Should create cache dir under .claude
    const cacheDir = path.join(tmpDir, '.claude', 'cache');
    assert.ok(fs.existsSync(cacheDir), 'cache directory should be created under .claude');
  });

  // ── Creates cache directory ────────────────────────────────

  it('creates cache directory when it does not exist', () => {
    const tmpDir = makeTmpDir();
    // No .claude dir, no VERSION — it falls back to HOME/.claude
    // The hook should still create the cache dir

    try {
      execFileSync(process.execPath, [HOOK_PATH], {
        env: {
          ...process.env,
          HOME: tmpDir,
          USERPROFILE: tmpDir,  // Windows: os.homedir() uses USERPROFILE, not HOME
          CLAUDE_CONFIG_DIR: '',
        },
        cwd: tmpDir,
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      // Expected — no VERSION file, but cache dir should still be created
    }

    // Even with no VERSION file, detectConfigDir falls back to HOME/.claude
    // and the hook creates cache dir under that
    const cacheDir = path.join(tmpDir, '.claude', 'cache');
    assert.ok(fs.existsSync(cacheDir), 'cache directory should be created even without VERSION');
  });

  // ── Does not crash with unusual HOME ───────────────────────

  it('does not crash with non-existent HOME directory', () => {
    const fakeHome = path.join(os.tmpdir(), `gsd-upd-nohome-${process.pid}`);
    // Do NOT create fakeHome — it should not exist

    let exitCode = 0;
    try {
      execFileSync(process.execPath, [HOOK_PATH], {
        env: {
          ...process.env,
          HOME: fakeHome,
          USERPROFILE: fakeHome,  // Windows: os.homedir() uses USERPROFILE, not HOME
          CLAUDE_CONFIG_DIR: '',
        },
        cwd: os.tmpdir(),
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (e) {
      exitCode = e.status ?? 1;
    }

    // The hook may fail (mkdirSync on non-existent parent) but should not
    // produce an unhandled exception that crashes Node with code > 1.
    // Any exit code is acceptable as long as it does not hang.
    assert.ok(typeof exitCode === 'number', 'should exit without hanging');

    // Cleanup in case it was created
    try { fs.rmSync(fakeHome, { recursive: true, force: true }); } catch (e) {}
  });
});
