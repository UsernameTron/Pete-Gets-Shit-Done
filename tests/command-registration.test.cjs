'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const REGISTERED = path.join(ROOT, 'commands', 'gsd');
const ENGINE = path.join(ROOT, 'get-shit-done', 'commands', 'gsd');

test('every engine command is also registered as a slash command', () => {
  const missing = fs.readdirSync(ENGINE)
    .filter((f) => f.endsWith('.md') && !fs.existsSync(path.join(REGISTERED, f)));
  assert.deepStrictEqual(missing, [], 'the installer only registers commands/gsd/');
});

test('checkpoint workflow sets overrides before node, where process.env can see them', () => {
  const wf = fs.readFileSync(path.join(ROOT, 'get-shit-done', 'workflows', 'checkpoint.md'), 'utf8');
  for (const name of ['CONTEXT_NOTE', 'NEXT_ACTION']) {
    assert.match(wf, new RegExp(`^${name}="[^"]*" node -e`, 'm'));
  }
});
