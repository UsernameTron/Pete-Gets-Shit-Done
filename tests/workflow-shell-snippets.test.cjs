'use strict';

// Runs the real bash blocks from the workflow files in a scratch project.

const { test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const WORKFLOWS = path.join(__dirname, '..', 'get-shit-done', 'workflows');
const isWindows = process.platform === 'win32';

let dir;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gsd-snippets-')); });
afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

function snippet(workflow, marker) {
  const text = fs.readFileSync(path.join(WORKFLOWS, workflow), 'utf8');
  const block = [...text.matchAll(/```bash\r?\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.includes(marker));
  assert.ok(block, `${workflow} should have a bash block containing "${marker}"`);
  return block;
}

function write(file, content = '') {
  const full = path.join(dir, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
}

function run(script) {
  // Stub npx and npm so no real runner is needed; each prints how it was called.
  for (const name of ['npx', 'npm']) {
    fs.chmodSync(write(`bin/${name}`, `#!/bin/sh\necho "${name} $*"\nexit "\${STUB_EXIT:-0}"\n`), 0o755);
  }
  const env = { ...process.env, PATH: `${path.join(dir, 'bin')}${path.delimiter}${process.env.PATH}` };
  delete env.NODE_TEST_CONTEXT; // let a nested `node --test` report normally
  return spawnSync('bash', ['-c', script], { cwd: dir, env, encoding: 'utf8' });
}

const gate = () => `REGRESSION_FILES=(a.test.js b.test.js)\n${snippet('execute-phase.md', '"${REGRESSION_FILES[@]}"')}`;

test('regression gate picks the runner the project uses', { skip: isWindows }, () => {
  const cases = [
    [{ devDependencies: { jest: '1' } }, /^npx jest a\.test\.js b\.test\.js /],
    [{ devDependencies: { vitest: '1' } }, /^npx vitest run a\.test\.js b\.test\.js$/m],
    [{ scripts: { test: 'node --test' } }, /^npm test$/m],
  ];
  for (const [pkg, expected] of cases) {
    write('package.json', JSON.stringify(pkg));
    assert.match(run(gate()).stdout, expected);
  }
});

test('regression gate reports a Jest failure instead of falling through to Vitest', { skip: isWindows }, () => {
  write('package.json', JSON.stringify({ devDependencies: { jest: '1' } }));
  const result = run(`STUB_EXIT=1; export STUB_EXIT\n${gate()}`);
  assert.notStrictEqual(result.status, 0);
  assert.doesNotMatch(result.stdout, /vitest/);
});

test('regression gate runs node --test when there is no usable test script', { skip: isWindows }, () => {
  write('package.json', JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } }));
  write('a.test.js', "require('node:test')('ok', () => {});");
  write('b.test.js', "require('node:test')('ok', () => {});");
  assert.strictEqual(run(gate()).status, 0);
  write('b.test.js', "require('node:test')('bad', () => { throw new Error('x'); });");
  assert.notStrictEqual(run(gate()).status, 0);
});

test('regression gate skips only the current phase', { skip: isWindows }, () => {
  for (const phase of ['04-a', '05-b', '15-c']) {
    write(`.planning/phases/${phase}/${phase.slice(0, 2)}-VERIFICATION.md`);
  }
  const script = `PHASE_NUMBER=5; PHASE_DIR=.planning/phases/05-b\n${snippet('execute-phase.md', 'PRIOR_VERIFICATIONS=')}\necho "$PRIOR_VERIFICATIONS"`;
  assert.deepStrictEqual(run(script).stdout.trim().split('\n').sort(), [
    '.planning/phases/04-a/04-VERIFICATION.md',
    '.planning/phases/15-c/15-VERIFICATION.md',
  ]);
});

test('pause-work finds the most recent phase from its plan files', { skip: isWindows }, () => {
  const script = snippet('pause-work.md', 'most recent phase directory');
  assert.strictEqual(run(script).stdout, '', 'no phases yet');
  fs.utimesSync(write('.planning/phases/04-old/04-01-PLAN.md'), 1000, 1000);
  write('.planning/phases/05-new/05-01-PLAN.md');
  const result = run(script);
  assert.strictEqual(result.stdout.trim(), '05-new');
  assert.strictEqual(result.stderr, '');
});
