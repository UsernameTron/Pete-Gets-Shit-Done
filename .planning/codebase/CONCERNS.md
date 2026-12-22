# Codebase Concerns

**Analysis Date:** 2026-12-22

Baseline at `a5fb02d`: `npm run test:coverage` passes, `npm run coverage:check` passes (95.73% lines, 86.41% branches), `node scripts/check-doc-drift.cjs` matches all 36 claims.

No P1 item is open. Suggested order: P2, starting with governance uninstall. Fixed on 2026-12-22: secret scan and `CLAUDE.md` deletion (PR #104), update path (PR #108), dev-dependency advisories (PR #109), `git commit -a` coverage (PR #110), shared secret scanner (PR #111).

## Tech Debt

**P3 - Oversized core modules:**
- Issue: `init.cjs` is 1,972 lines (command initializers plus skill discovery and audit), `core.cjs` is 1,751.
- Files: `get-shit-done/bin/lib/init.cjs`, `get-shit-done/bin/lib/core.cjs`
- Impact: Unrelated changes collide in the same files.
- Fix approach: Extract the skill operations to `get-shit-done/bin/lib/skills.cjs`.

**P3 - Stray duplicate command file:**
- Issue: `get-shit-done/commands/gsd/workstreams.md` is a near copy of `commands/gsd/workstreams.md`, missing the `workflow-exemption` comment.
- Files: `get-shit-done/commands/gsd/workstreams.md`, `get-shit-done/workflows/ecosystem-map.md`
- Impact: Two sources to edit; only `commands/gsd/` holds the registered slash commands.
- Fix approach: Delete the copy after updating the directory-exists assertion in `tests/integ-plugin-ecosystem.test.cjs`, the `ecosystem-map.md` row and `docs/DEVOPS-HANDOFF.md`.

**P3 - Stale project state:**
- Issue: `.planning/STATE.md` (last activity 2026-07-17) says v3.1 CONDUCTOR phase-01 awaits execution. `tasks/todo.md` puts it on branch `gsd/v3.1-conductor` (unpushed); no such branch is listed by `git branch -a` in this clone. `CLAUDE.md` names a project root (`~/projects/...`) that does not exist on this machine.
- Impact: Session-start commands route from outdated state.
- Fix approach: Decide whether M06 is live or parked, record it, run `/gsd:sync-docs`.

**P3 - Version number does not move:**
- Issue: `package.json` is `1.30.0` while milestones are at v3.x.
- Impact: Hook version headers cannot distinguish builds. The update check works around it by comparing the install commit (`SOURCE_COMMIT`) with the clone HEAD.
- Fix approach: Bump the version on each shipped change set (no npm publish).

## Known Bugs

**RESOLVED (PR #104, #110, #111) - Governance secret scan:** The PreToolUse hook and the git pre-commit hook both run `gsd-tools secret-scan --staged` (`get-shit-done/bin/lib/secret-scan.cjs`), and a reinstall upgrades both earlier stock commands in place. The PreToolUse hook alone cannot see `git commit -a` or pathspec commits; `/gsd:harden-repo --hooks` adds that coverage, per repo and on request.

**RESOLVED (PR #104) - Uninstall deleted a customized `CLAUDE.md`:** It deletes only a file byte-identical to the template.

**RESOLVED (PR #108) - Update path installed upstream npm:** The installer records `get-shit-done/SOURCE` and `SOURCE_COMMIT`, and `hooks/gsd-check-update.js` and `get-shit-done/workflows/update.md` use only that clone.

**P2 - Uninstall overwrites or deletes edited context guides:**
- Symptoms: User edits to the six `context/*.md` guides are lost.
- Files: `bin/lib/governance.js` (`installGovernance`, `uninstallGovernance`)
- Trigger: Uninstall deletes them by filename; install overwrites them on every run (`copyFileSync`).
- Fix approach: Apply the byte-identical-to-template rule used for `CLAUDE.md`.

**P2 - Uninstall leaves most stock governance hooks and every permission:**
- Symptoms: After `--uninstall`, `settings.json` still holds 9 of the 10 governance hooks and all 25 allow rules. Blocking Stop and commit hooks stay active. Only the secret-scan hook is removed (exact match on `SECRET_SCAN_COMMAND`).
- Files: `bin/lib/governance.js` (`uninstallGovernance`), `governance/templates/global/settings-hooks.json`
- Trigger: Reproduced in a sandbox HOME. The marker filter skips any command containing `.js`, which also matches `.json` and `'*.js'`. `STAGED_DOCS`, `SECRETS_FOUND`, `NESTED_GIT`, `FILE_EXT`, `UNCOMMITTED` and `TASK_STATE` match nothing in the template. `HAS_TASKS` matches only the `SessionStart` command, which the `.js` check exempts.
- Fix approach: Remove entries that match the template exactly or whose hash is in `gsd-governance-hooks.json` (read it before the function deletes it); assert an empty `hooks` object after uninstalling a real template install.

**P2 - Reinstall restores permission rules the user removed:**
- Symptoms: A removed `Bash(git *)` allow rule returns on the next install.
- Files: `bin/lib/governance.js` (`mergeGovernanceJson` permissions branch)
- Trigger: Reproduced in a sandbox HOME (24 rules back to 25).
- Fix approach: Record installed rules in `gsd-governance-hooks.json`, as hooks already are.

**P2 - Stale-hook detection never fires:**
- Symptoms: Outdated hooks are never reported in the statusline.
- Files: `hooks/gsd-check-update.js`, `bin/lib/install-steps.js` (line 271)
- Trigger: The check scans `<config>/get-shit-done/hooks/`; hooks install to `<config>/hooks/`.
- Fix approach: Scan `<config>/hooks/` and test against a real install layout.

**P3 - Two secret-pattern lists kept in step by hand:**
- Symptoms: A pattern added to one scanner is silently missing from the other.
- Files: `get-shit-done/bin/lib/secret-scan.cjs` (`SECRET_PATTERNS`), `scripts/secret-scan.sh`
- Trigger: Editing either list. No test compares them.
- Fix approach: Add a test that parses the shell array and compares labels and regexes.

**P3 - `parseTomlKeyPath` accepts a trailing dot:**
- Symptoms: `parseTomlKeyPath('a.')` returns `['a']`.
- Files: `bin/lib/toml.js`
- Trigger: Invalid user `config.toml` only.
- Fix approach: Return null for an empty trailing segment, with a test.

## Security Considerations

**P2 - `harden-repo --fix` can weaken protection:**
- Risk: The PUT payload is built from a fixed field list. It omits `require_last_push_approval`, `dismissal_restrictions`, `bypass_pull_request_allowances`, `required_conversation_resolution`, `lock_branch`, `block_creations`, `allow_fork_syncing` and per-check `app_id`, and it forces approval count to 0, code owner review off and `enforce_admins` off. The module header promises read-merge-PUT.
- Files: `get-shit-done/bin/lib/harden-repo.cjs` (`STANDARD_POLICY`, `mergePolicy`)
- Current mitigation: `--dry-run`; unreadable protection (404) stops instead of overwriting.
- Recommendations: Start the payload from the current settings and only tighten (max of approval counts, OR of boolean requirements). Run `--dry-run` first until then.

**P3 - Write guards cover a narrow tool set:**
- Risk: Config protection and the injection guard act only on `Write` and `Edit`; a Bash redirect or `MultiEdit` bypasses them. Both exit 0 on a parse error despite "fail-closed" headers.
- Files: `hooks/gsd-config-protection.js`, `hooks/gsd-prompt-guard.js`, `bin/lib/settings-hooks.js`
- Current mitigation: Documented as defense-in-depth.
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

**Planning lock forced acquisition:**
- Files: `get-shit-done/bin/lib/core.cjs` (`withPlanningLock`)
- Why fragile: Wait timeout is 10s but stale age is 30s. After 10s it unlinks the lock even if the holder is alive, then runs `fn()` without taking a new lock.
- Safe modification: Keep callbacks short; if changing, fail or re-acquire instead of running unlocked.
- Test coverage: Add a case with a live, fresh lock held past the timeout.

**Governance hooks as one-line shell strings:**
- Files: `governance/templates/global/settings-hooks.json`
- Why fragile: Escaped one-liners that grep the raw JSON tool input; the uninstall bug above and the earlier secret-scan bug come from this.
- Safe modification: Move logic into script files under `governance/scripts/` and test each by executing it.
- Test coverage: `tests/governance-secret-scan.test.cjs` executes the secret-scan command and its migration. `tests/integ-governance-hooks.test.cjs` checks the others by template content only.

**Per-repo pre-commit hook outlives GSD:**
- Files: `get-shit-done/bin/lib/secret-scan.cjs` (`installHook`)
- Why fragile: The hook stores the absolute path of `gsd-tools.cjs` and blocks every commit if it is missing. Uninstall does not touch `.git/hooks/`.
- Safe modification: After an uninstall or config-dir move, delete the repo's `.git/hooks/pre-commit` or rerun `harden-repo --hooks`.

**Governance hook record:**
- Files: `bin/lib/governance.js`
- Why fragile: `gsd-governance-hooks.json` is parsed without a guard, so a corrupt record aborts install. Pre-record installs are treated as having every current template hook, so new hooks are not added (marked `ponytail:` in code).
- Safe modification: Treat an unparseable record as absent, with a warning.

**Installer registration lists:**
- Files: `bin/lib/settings-hooks.js`, `bin/lib/uninstall-steps.js`, `scripts/build-hooks.js`
- Why fragile: Hook names are listed separately for install, file removal, settings removal and build.
- Safe modification: Update all four lists together and run `npm run test:e2e`.

## Scaling Limits

**Execution history JSONL:**
- Current capacity: Rotates at 1,000 records to the newest 500.
- Limit: Adequate for single-user CLI use.
- Scaling path: None needed.

## Dependencies at Risk

No runtime dependencies; dev dependencies are `c8` ^12.0.0 and `esbuild` ^0.28.1, with `overrides` for `glob` and `minimatch` (required by `test-exclude`) in `package.json`. `npm audit` reports 0 vulnerabilities. No CI step for it exists in `.github/workflows/test.yml` (it is a deferred item in `tasks/todo.md`).

## Test Coverage Gaps

**Install and uninstall outcomes on user-owned content (High):**
- What's not tested: Uninstall with an edited context guide; removal of the real template hooks (`tests/install-coverage-governance.test.cjs` uses stand-in commands); reinstall after removing a permission.
- Files: `bin/lib/governance.js`
- Risk: Data loss and leftover blocking hooks, as listed above.
- Priority: High

**Behavior of shipped hook commands (High):**
- What's not tested: Executing any template hook command other than the secret scan.
- Files: `governance/templates/global/settings-hooks.json`
- Risk: A guard reports active but does nothing.
- Priority: Medium

**Branch coverage is not gated (Low):**
- What's not tested: Lowest branch coverage is `daily.cjs` 60%, `antigravity.js` 61%, `profile-output.cjs` 72%, `cursor.js` and `windsurf.js` 73%, `gsd-statusline.js` 74%, `commands.cjs` 74%.
- Files: `get-shit-done/bin/lib/`, `bin/lib/converters/`, `hooks/`
- Risk: Untested error and fallback paths. Line floors are enforced in CI; `scripts/ci-coverage-report.sh` is advisory.
- Priority: Low

**Remote branch protection (unverified):**
- What's not checked: The six required checks stated in `CLAUDE.md`. The `gh api` protection read returned 404 with the active account, which needs admin access.
- Priority: Low

---

*Concerns audit: 2026-12-22*
