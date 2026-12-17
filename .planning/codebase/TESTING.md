# Testing Patterns

**Analysis Date:** 2026-12-17

## Test Framework

`package.json` requires Node.js 20 or later. The suites use the built-in `node:test` runner with `node:assert` or `node:assert/strict`. The coverage tool is c8 11.0.0 in `package-lock.json`. Run from the repository root in an isolated checkout, with a disposable home directory and runtime config overrides cleared.

```bash
npm ci
npm run build:hooks
npm test
npm run test:e2e
npm run test:coverage:full
npm run coverage:check
node scripts/check-doc-drift.cjs --json
for t in governance/tests/test_*.sh; do bash "$t" || exit 1; done
```

Run these commands serially. `tests/build-hooks.test.cjs` removes and recreates `hooks/dist/`, temporarily renames a hook and writes invalid syntax into `hooks/gsd-config-protection.js` to test build failures. `scripts/check-doc-drift.cjs` can launch the suite again to measure test counts.

**Reporting.** Follow `CLAUDE.md` and take pass totals from the run under review. Keep the two Node versions and repeated coverage runs separate. The smoke suite is a subset of the end-to-end suite. Report the five `governance/tests/test_*.sh` scripts separately from the Node tests. Record measured results in `.planning/CONFIDENCE.md`.

## Test File Organization

- `scripts/run-tests.cjs` sorts and runs only the top-level `tests/*.test.cjs` files. Its child process uses a temporary `HOME` and `USERPROFILE` and clears `CLAUDE_CONFIG_DIR`. Other environment variables are inherited.
- `scripts/run-e2e-tests.cjs` discovers `tests/e2e/*.test.cjs` files separately and inherits the caller environment. `npm run test:e2e:smoke` narrows this to `*.smoke.test.cjs`.
- `tests/helpers.cjs` supplies repository and CLI helpers. `tests/e2e/fixtures.cjs`, `tests/e2e/assertions.cjs` and `tests/e2e/mock-layer.cjs` serve the end-to-end suite.
- `governance/tests/test_*.sh` runs independently of the Node runners. Match `.github/workflows/test.yml` when adding shell checks.

## Test Structure

Use `describe` to group a command and `test` or `it` for observable behavior. Set up a new temporary project for each mutating case, then remove it in `afterEach`. This abbreviated pattern follows `tests/uat.test.cjs`.

```js
const { describe, test, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { runGsdTools, createTempProject, cleanup } = require('./helpers.cjs');

describe('audit-uat command', () => {
  let tmpDir;
  beforeEach(() => { tmpDir = createTempProject(); });
  afterEach(() => { cleanup(tmpDir); });

  test('an empty project has no pending items', () => {
    const result = runGsdTools(['audit-uat', '--raw'], tmpDir);
    assert.ok(result.success, result.error);
    const output = JSON.parse(result.output);
    assert.deepStrictEqual(output.results, []);
    assert.strictEqual(output.summary.total_items, 0);
    assert.strictEqual(output.skipped, undefined);
  });
});
```

## Mocking

Use local stubs for external calls. In `tests/commands.test.cjs`, the web search suite saves and restores the original fetch function and captures CLI output. An example failure stub is shown below.

```js
global.fetch = async () => {
  throw new Error('Network timeout');
};
```

For multi-step scenarios, `tests/e2e/mock-layer.cjs` exposes helpers for deterministic responses and tracking calls. Keep real parsing, CLI dispatch and filesystem reads in integration tests. `tests/e2e/milestone-lifecycle.test.cjs` uses `execFileSync` and parses the emitted JSON, with a 15-second subprocess timeout.

## Fixtures and Factories

Choose helpers in `tests/helpers.cjs` according to the precondition.

| Helper | Initial state |
| --- | --- |
| `createTempDir()` | Empty temporary directory |
| `createTempProject()` | Temporary project with `.planning/phases/` |
| `createTempGitProject()` | Temporary Git repository with a committed project document |

Use `tests/e2e/fixtures.cjs` to model milestone progress. For example, `tests/e2e/milestone-lifecycle.test.cjs` uses its own CLI helper and registers `fixtureCleanup()` in teardown.

```js
const dir = createMidMilestoneProject();
const result = runGsdTools(['init', 'new-milestone'], dir);
```

Keep link validation cases under `tests/fixtures/doc-links/` and coverage and numeric drift cases under `tests/fixtures/doc-drift/`. `tests/fixtures/README.md` documents the regression corpus for the lesson-capture hook.

## Coverage

`npm run test:coverage` produces terminal output and `coverage/coverage-final.json`. `npm run test:coverage:full` also emits LCOV and JSON summary data. The `coverage:check` script in `package.json` enforces line coverage of 90% overall, 80% per file and 95% for `get-shit-done/bin/lib/security.cjs`.

`.c8rc.json` includes the runtime, installer, hook sources, project lesson hook and selected scripts. It includes unexecuted files in scope and excludes tests and generated hook bundles. End-to-end and governance counts remain separate.

**Verify scope as well as thresholds.** Compare repository-relative paths in `coverage/coverage-summary.json` between Node 20 and Node 22 when changing the `test-exclude` overrides in `package.json`. Check that both summaries include `get-shit-done/bin/lib/confidence-markers.cjs` and `get-shit-done/bin/lib/security.cjs`. Inspect the lowest file separately from the aggregate. Use the fresh JSON summary for exact percentages.

## Test Types

- **Unit.** Exercise parsing helpers or errors directly, as in `tests/workstream.test.cjs`.
- **Integration.** Run real CLI arguments against temporary directories with `tests/helpers.cjs` and verify the response and resulting files.
- **End-to-end.** Test command sequences and milestone states using `tests/e2e/pipeline-plan-execute.test.cjs` and `tests/e2e/milestone-lifecycle.test.cjs`.
- **CI.** `.github/workflows/test.yml` runs the main suite under coverage on Ubuntu with Node 20 and 22 and macOS with Node 22. Ubuntu enforces thresholds. Ubuntu Node 22 checks numeric drift. Governance and link validation run in separate jobs. Use the workflow's documented exclusions for link fixtures and archived planning documents. The E2E runner needs a separate invocation.

## Common Patterns

**Confidence markers.** Run `node --test tests/confidence.test.cjs`. The workflow contract checks the quoted helper invocation in `get-shit-done/workflows/confidence.md` and the failure rule for leg 6. For behavioral regressions, run the scanner as a child process with a separate temporary Git repository as its working directory.

1. Put real comment markers next to quoted examples in source, tests and scripts. Assert the exact relative paths, one-based line numbers and marker names. Include spaces and shell punctuation in filenames, CRLF, block comments and owner-qualified markers. For template literals, pair comments inside nested substitutions with marker-like template text. For shell heredocs, pair body text with real comments around quoted, queued and continued delimiters.
2. Stage a Markdown file, then append unfinished tasks. Check that the working copy supplies the results and that completed tasks, prose and fenced examples stay out. Keep cases for punctuation in YAML, shell parameter expansion and consecutive Markdown tasks.
3. Verify zero findings for identifiers, strings, regexes, ignored files, fixture data and binary files. The symlink case runs on non-Windows systems. Run from a non-Git directory to verify a nonzero exit, a diagnostic and no clean result.

**Codex startup.** `tests/codex-config.test.cjs` sets `GSD_TEST_MODE` before importing `bin/install.js`. Its local and global fixtures exercise the installer in a temporary project with spaces, an apostrophe and a dollar sign in its path. Use a conflicting host directory and a package with `type` set to `module` to detect path and module errors.

1. Read the nested `SessionStart` handler from the generated `config.toml`. Check the installed `get-shit-done/hooks/gsd-check-update.cjs` version and SHA-256 against `gsd-file-manifest.json`.
2. Run that generated command from a nested directory. Point `GSD_UPDATE_SOURCE` at a local package fixture. Poll for complete JSON in the target’s `cache/gsd-update-check.json` for up to five seconds because the checker detaches. Check both version fields, the source and the absence of writes to the competing host.
3. Reinstall and verify one registration and cleared cache. Uninstall and verify the user’s package and unrelated hook remain intact. Cover existing `hooks.json`, legacy TOML, opt-outs, user agent settings and trust settings with separate cases.
4. In `tests/install-lib-branches.test.cjs`, distinguish incomplete dotted keys and table headers from dots inside a quoted key such as `["agents.gsd-personal"]`. Assert exact preservation of malformed lines on either side of the managed block with LF and CRLF endings.

For a focused run, use `node --test tests/uat.test.cjs`. For documentation drift, `scripts/check-doc-drift.cjs` requires coverage data less than an hour old. The checker exits with status 2 when coverage is absent or stale.

**Async testing.** Await the command before parsing captured output. The following excerpt from `tests/commands.test.cjs` pairs with the failure stub above.

```js
await cmdWebsearch('test query', {}, false);
const output = JSON.parse(captured);
assert.strictEqual(output.available, false);
assert.strictEqual(output.error, 'Network timeout');
```

**Error testing.** For a thrown validation error, match the reason as in `tests/workstream.test.cjs`. For a subprocess failure, check `result.success` and `result.error` from `tests/helpers.cjs`.

```js
assert.throws(() => migrateToWorkstreams(tmpDir, ''), /Invalid workstream name/);
```

---

*Testing analysis: 2026-12-17*
