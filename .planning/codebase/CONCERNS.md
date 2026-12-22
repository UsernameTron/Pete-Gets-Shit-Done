# Codebase Concerns

**Analysis Date:** 2026-12-22

Verified against `8951c89` by reading the code. The test suite was not run for this audit. Branch figures come from the `coverage/coverage-final.json` present in the main checkout.

No P1 item is open. Suggested order is P2, starting with context guides on uninstall and `harden-repo --fix`.

## Tech Debt

**P3 - Oversized core modules:**
- Issue: `init.cjs` is 1,972 lines (command initializers plus skill discovery and audit), `core.cjs` is 1,751.
- Files: `get-shit-done/bin/lib/init.cjs`, `get-shit-done/bin/lib/core.cjs`
- Impact: Unrelated changes collide in the same files.
- Fix approach: Extract the skill operations to `get-shit-done/bin/lib/skills.cjs`.

**P3 - Stray duplicate command file:**
- Issue: `get-shit-done/commands/gsd/workstreams.md` is a near copy of `commands/gsd/workstreams.md`, missing the `workflow-exemption` comment.
- Files: `get-shit-done/commands/gsd/workstreams.md`, `get-shit-done/workflows/ecosystem-map.md` (line 27)
- Impact: Two sources to edit; only `commands/gsd/` holds the registered slash commands.
- Fix approach: Delete the copy after updating the directory-exists assertion in `tests/integ-plugin-ecosystem.test.cjs`, the `ecosystem-map.md` row and `docs/DEVOPS-HANDOFF.md`.

**P3 - Stale project state:**
- Issue: `.planning/STATE.md` (last activity 2026-07-17) says v3.1 CONDUCTOR phase-01 awaits execution. `tasks/todo.md` puts it on branch `gsd/v3.1-conductor` (unpushed); `git branch -a` lists no such branch. `CLAUDE.md` names a project root (`/Users/cpconnor/projects/Pete-Gets-Shit-Done`) that does not exist on this machine.
- Impact: Session-start commands route from outdated state.
- Fix approach: Decide whether M06 is live or parked, record it, run `/gsd:sync-docs`.

**P3 - Version number does not move:**
- Issue: `package.json` is `1.30.0` while milestones are at v3.x.
- Impact: Hook version headers cannot distinguish builds. The update check works around it by comparing the install commit (`SOURCE_COMMIT`) with the clone HEAD.
- Fix approach: Bump the version on each shipped change set (no npm publish).

## Known Bugs

**P2 - Reinstall restores permission rules the user removed:**
- Symptoms: A removed `Bash(git *)` allow rule returns on the next install.
- Files: `bin/lib/governance.js` (lines 153-168)
- Trigger: The permissions branch appends any template rule missing from settings. The record of added rules is written but not consulted on install.
- Fix approach: Skip rules already listed in `record.permissions` in `gsd-governance-hooks.json`, as hooks already are.

**P3 - Uninstall removes user hooks that share an entry with a GSD hook:**
- Symptoms: A user command placed in the same matcher entry as a GSD hook disappears on uninstall.
- Files: `bin/lib/uninstall-steps.js` (`removeHookEntries`, line 135)
- Trigger: The whole entry is dropped when any of its hooks matches a marker.
- Fix approach: Filter the matching hooks inside the entry and drop the entry only when empty.

**P3 - Codex SessionStart hook points at a file that is never installed:**
- Symptoms: The Codex update-check hook registered in `config.toml` cannot run.
- Files: `bin/lib/runtimes/codex.js` (line 26)
- Trigger: It registers `get-shit-done/hooks/gsd-update-check.js`; the Codex runtime installs no hook files, and the source file is named `gsd-check-update.js`.
- Fix approach: Install the hook for Codex under the registered path, or drop the registration.

**P3 - Context guides from installs made before guide hashes were recorded:**
- Symptoms: An older stock guide is kept on reinstall and uninstall, with a warning, because it cannot be told from an edited one.
- Files: `bin/lib/governance.js` (context guide block in `installGovernance`)
- Trigger: Upgrading an install that has no `context` key in `gsd-governance-hooks.json` after a template change.
- Fix approach: Delete the guide and reinstall; or ship hashes of retired guide versions.

**P3 - Two secret-pattern lists kept in step by hand:**
- Symptoms: A pattern added to one scanner is silently missing from the other.
- Files: `get-shit-done/bin/lib/secret-scan.cjs` (`SECRET_PATTERNS`), `scripts/secret-scan.sh`
- Trigger: Editing either list. No test compares them.
- Fix approach: Add a test that parses the shell array and compares labels and regexes.

**P3 - `parseTomlKeyPath` accepts a trailing dot:**
- Symptoms: `parseTomlKeyPath('a.')` returns `['a']`.
- Files: `bin/lib/toml.js` (line 122)
- Trigger: Invalid user `config.toml` only.
- Fix approach: Return null for an empty trailing segment, with a test.

## Security Considerations

**P3 - Git guards read the command with a word splitter, not a shell:**
- Risk: The guards (`gsd-tools git-guard <check>`) now read the git subcommand, so `git -C <dir> commit`, wrappers, later lines, `sh -c` and substitutions are guarded. They are a check on an agent's own mistakes, not a sandbox. Known gaps: git and shell aliases, scripts that call git, obfuscated spellings, `-C "$VAR"` (falls back to the current directory), a quoted parenthesis inside `$(...)`, and a substitution checked in the directory the line ends in. `git commit -a` and `git commit <paths>` are not checked for private files.
- Risk: `git status` and `git add --dry-run` run inside the target repository before the tool call is approved. `core.fsmonitor`, hooks and configured filter drivers are disabled for those calls. With drivers off, a filtered file with stale stat data (an LFS file just touched) can read as modified to the push guard.
- Files: `get-shit-done/bin/lib/git-guard.cjs`, `governance/templates/global/settings-hooks.json`
- Current mitigation: The secret scan fails closed; the other guards fail safe. `/gsd:harden-repo --hooks` adds a git pre-commit secret scan that does not depend on command parsing.
- Recommendations: A real shell parser is the upgrade path for the parsing gaps.
- Note: `git add -A`, `git add .` and directory adds are now judged by the files they would stage. A repository that tracks a root `state/`, `context/` or `outputs/` directory on purpose must edit the hook.

**P3 - `harden-repo --fix` payload shapes are unit-tested only:**
- Risk: The GET-to-PUT conversion (actor lists, `checks` with `app_id`, `{ enabled }` flags) follows the documented API but has not been run against GitHub. `required_signatures` is left to its own endpoint.
- Files: `get-shit-done/bin/lib/harden-repo.cjs` (`mergePolicy`)
- Current mitigation: `--dry-run` prints the payload; the fix only tightens and keeps stricter settings.
- Recommendations: Run `--dry-run` and read the payload before the first `--fix` on a repo with non-default protection.

**P3 - Write guards cover a narrow tool set:**
- Risk: Config protection and the injection guard act only on `Write` and `Edit`; a Bash redirect or `MultiEdit` bypasses them. Both exit 0 on a parse error despite "fail-closed" headers.
- Files: `hooks/gsd-config-protection.js`, `hooks/gsd-prompt-guard.js`, `bin/lib/settings-hooks.js` (lines 16-17)
- Current mitigation: The injection guard is documented as defense-in-depth.
- Recommendations: Add `MultiEdit` to matcher and tool check; correct the header wording.

**UAT shell execution (mitigated, keep the invariant):**
- Risk: PLAN.md-derived text reaching a shell.
- Files: `get-shit-done/bin/lib/uat-patterns.cjs`, `get-shit-done/bin/lib/uat-runner.cjs`
- Current mitigation: argv assertions run with no shell; only two static patterns set `shell: true`, guarded by a test.
- Recommendations: Do not add interpolation to a `shell: true` pattern.

## Performance Bottlenecks

**Planning lock polling:**
- Problem: Each retry spawns a `sleep` process.
- Files: `get-shit-done/bin/lib/core.cjs` (line 790)
- Cause: Synchronous wait implemented via `spawnSync('sleep', ...)`; where `sleep` is unavailable the loop spins.
- Improvement path: `Atomics.wait` on a throwaway `SharedArrayBuffer`.

## Fragile Areas

**Planning lock acquisition:**
- Files: `get-shit-done/bin/lib/core.cjs` (`withPlanningLock`, line 754)
- Why fragile: Wait timeout is 10s but stale age is 30s. After 10s it unlinks the lock even if the holder is alive, then runs `fn()` without taking a new lock. `fn()` also runs inside the `try` that handles `EEXIST`, so a callback throwing `EEXIST` is run again.
- Safe modification: Keep callbacks short; if changing, separate acquisition from the callback and fail instead of running unlocked.
- Test coverage: `tests/core.test.cjs` covers stale and forced acquisition. No `EEXIST` callback case was seen in the test names read.

**Governance hooks as one-line shell strings:**
- Files: `governance/templates/global/settings-hooks.json`
- Why fragile: Escaped one-liners that grep the raw JSON tool input. Any edit to a command also needs a `RETIRED_HOOK_COMMANDS` entry in `bin/lib/governance.js`, or existing installs keep the old form and uninstall leaves it behind.
- Safe modification: Move logic into script files under `governance/scripts/` and test each by executing it.
- Test coverage: `tests/governance-secret-scan.test.cjs` executes the secret-scan command and its migration. `tests/integ-governance-hooks.test.cjs` checks template wiring.

**Stop hook blocks on every dirty tree:**
- Files: `governance/templates/global/settings-hooks.json` (line 93)
- Why fragile: It exits 2 whenever files are uncommitted and does not read `stop_hook_active`, so a session that cannot commit is blocked repeatedly until `.planning/.review-pending` exists.
- Safe modification: Approve when `stop_hook_active` is true.

**Per-repo pre-commit hook outlives GSD:**
- Files: `get-shit-done/bin/lib/secret-scan.cjs` (`installHook`)
- Why fragile: The hook stores the absolute path of `gsd-tools.cjs` and blocks every commit if it is missing. Uninstall does not touch `.git/hooks/`.
- Safe modification: After an uninstall or config-dir move, delete the repo's `.git/hooks/pre-commit` or rerun `harden-repo --hooks`.

**Governance hook record:**
- Files: `bin/lib/governance.js` (line 106)
- Why fragile: Install parses `gsd-governance-hooks.json` without a guard, so a corrupt record aborts install. Pre-record installs are treated as having every current template hook, so new hooks are not added (marked `ponytail:` at line 115).
- Safe modification: Treat an unparseable record as absent, with a warning.

**Installer registration lists:**
- Files: `bin/lib/settings-hooks.js`, `bin/lib/uninstall-steps.js`, `scripts/build-hooks.js`
- Why fragile: Hook names are listed separately for install, file removal, settings removal and build.
- Safe modification: Update all four lists together and run `npm run test:e2e`.

## Scaling Limits

**Execution history JSONL:**
- Current capacity: Rotates at 1,000 records to the newest 500 (`get-shit-done/bin/lib/history.cjs`).
- Limit: Adequate for single-user CLI use.
- Scaling path: None needed.

## Dependencies at Risk

No runtime dependencies; dev dependencies are `c8` ^12.0.0 and `esbuild` ^0.28.1, with `overrides` for `glob` and `minimatch` in `package.json`. No `npm audit` step exists in `.github/workflows/test.yml` (deferred item in `tasks/todo.md` line 51).

## Test Coverage Gaps

**Install and uninstall outcomes on user-owned content:**
- What's not tested: Uninstall with a shared hook entry; reinstall after removing a permission.
- Files: `bin/lib/governance.js`, `bin/lib/uninstall-steps.js`
- Risk: Data loss, as listed above.
- Priority: High

**Behavior of shipped hook commands:**
- What's not tested: Executing the template hook commands other than the six git guards (PostToolUse, Stop and SessionStart entries).
- Files: `governance/templates/global/settings-hooks.json`
- Risk: A guard reports active but does nothing.
- Priority: Medium

**Branch coverage is not gated:**
- What's not tested: Lowest branch coverage is `daily.cjs` 60%, `antigravity.js` 61%, `profile-output.cjs` 72%, `cursor.js` and `windsurf.js` 73%, `gsd-statusline.js` and `commands.cjs` 74%.
- Files: `get-shit-done/bin/lib/`, `bin/lib/converters/`, `hooks/`
- Risk: Untested error and fallback paths. `coverage:check` in `package.json` gates lines only.
- Priority: Low

**Remote branch protection (unverified):**
- What's not checked: The six required checks stated in `CLAUDE.md`. Reading protection needs admin access and was not attempted in this audit.
- Priority: Low

---

*Concerns audit: 2026-12-22*
