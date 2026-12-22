# Codebase Concerns

**Analysis Date:** 2026-12-22

Baseline at `a5fb02d`: `npm run test:coverage` passes, `npm run coverage:check` passes (95.73% lines, 86.41% branches), `node scripts/check-doc-drift.cjs` matches all 36 claims. None of the P1 items below is caught by the suite or CI.

Suggested order: P1 update path, then P2. The secret-scan and uninstall P1s were fixed in PR #104 (2026-12-22).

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
- Issue: `.planning/STATE.md` (last activity 2026-07-17) says v3.1 CONDUCTOR phase-01 awaits execution. `tasks/todo.md` puts it on branch `gsd/v3.1-conductor` (unpushed); no such branch is listed by `git branch -a` in this clone. `CLAUDE.md` Status was last verified 2026-10-26 and names a project root (`~/projects/...`) that does not exist on this machine.
- Impact: Session-start commands route from outdated state.
- Fix approach: Decide whether M06 is live or parked, record it, run `/gsd:sync-docs`.

**P3 - Version number does not move:**
- Issue: `package.json` is `1.30.0` while milestones are at v3.x.
- Impact: Version comparison in `hooks/gsd-check-update.js` and hook version headers cannot distinguish builds.
- Fix approach: Bump the version on each shipped change set (no npm publish).

## Known Bugs

**RESOLVED (PR #104) - Governance secret-scan hook never matched:** It now scans the staged diff's added lines, and a reinstall upgrades the old command in place. A PreToolUse hook cannot see `git commit -a` or pathspec commits; `/gsd:harden-repo --hooks` installs a git pre-commit hook that does, per repo.
- Symptoms: Commits containing `API_KEY`, `password`, `ghp_` and similar are not blocked.
- Files: `governance/templates/global/settings-hooks.json`
- Trigger: The command runs `git diff --cached -S 'sk-ant-\|sk-proj-\|...'` without `--pickaxe-regex`, so git searches for that whole string literally. Reproduced in a scratch repo: staged `API_KEY="x"` produced 0 lines of output; `--pickaxe-regex -S 'API_KEY|password'` produced 8.
- Workaround: GitHub push protection on the remote. No local protection.
- Fix approach: Use `-G` with `-E`-style alternation or add `--pickaxe-regex`, and add a test that executes the hook command against a staged fake secret. Existing installs keep the broken command because edited or changed template hooks are not replaced (`bin/lib/governance.js`), so ship a migration.

**RESOLVED (PR #104) - Uninstall deleted a customized `CLAUDE.md`:** It now deletes only a file byte-identical to the template. The `context/*.md` note below still applies.
- Symptoms: `--uninstall` removes the user's global memory file, with no backup.
- Files: `bin/lib/governance.js` (`uninstallGovernance`)
- Trigger: Any `CLAUDE.md` in the target dir or its parent containing both `Global Claude Code Configuration` and `gsd`. Reproduced in a sandbox HOME: a customized file was deleted. Install deliberately preserves that same file.
- Workaround: Copy `CLAUDE.md` aside before uninstalling.
- Fix approach: Delete only when byte-identical to the template.
- Related: the same function deletes the six `context/*.md` guides by filename, and install overwrites them on every run (`copyFileSync`), so user edits are lost both ways.

**P1 - Update paths install upstream npm over this fork:**
- Symptoms: `/gsd:update` runs `npx -y get-shit-done-cc@latest`; `/gsd:health` advice says the same. This contradicts the `[Distribution]` rule in `tasks/lessons.md` (2026-07-29).
- Files: `commands/gsd/update.md`, `get-shit-done/workflows/update.md`, `get-shit-done/workflows/help.md`, `get-shit-done/bin/lib/verify.cjs` (lines 774-778), `bin/install.js` (line 94)
- Trigger: Run `/gsd:update` from any install made from this repo. The update check hardcodes the clone at `~/projects/Pete-Gets-Shit-Done` (`hooks/gsd-check-update.js`); that path is absent here, so it falls back to `npm view` and reports the upstream version unless `GSD_UPDATE_SOURCE` is set.
- Workaround: Set `GSD_UPDATE_SOURCE` to this clone's `package.json`; never run `/gsd:update`.
- Fix approach: Record the clone path at install time, remove the npm fallback, and replace the update workflow with pull plus reinstall.

**P2 - Uninstall leaves every governance hook and permission:**
- Symptoms: After `--uninstall`, `settings.json` still holds all 10 governance hooks and 25 allow rules. Blocking Stop and commit hooks stay active.
- Files: `bin/lib/governance.js`, `governance/templates/global/settings-hooks.json`
- Trigger: Reproduced in a sandbox HOME. Removal looks for markers (`HAS_TASKS`, `STAGED_DOCS`, `SECRETS_FOUND`, ...); only one template command contains one, and it is exempted because it contains `.js` (a `*.js` glob).
- Fix approach: Remove entries whose hash is in `gsd-governance-hooks.json` or matches the template exactly; assert an empty `hooks` object in `tests/install-cli-matrix.test.cjs`.

**P2 - Reinstall restores permission rules the user removed:**
- Symptoms: A removed `Bash(git *)` allow rule returns on the next install.
- Files: `bin/lib/governance.js` (`mergeGovernanceJson` permissions branch)
- Trigger: Reproduced in a sandbox HOME (24 rules back to 25).
- Fix approach: Record installed rules in `gsd-governance-hooks.json`, as hooks already are.

**P2 - Stale-hook detection never fires:**
- Symptoms: Outdated hooks are never reported in the statusline.
- Files: `hooks/gsd-check-update.js`, `bin/lib/install-steps.js` (line 252)
- Trigger: The check scans `<config>/get-shit-done/hooks/`; hooks install to `<config>/hooks/`.
- Fix approach: Scan `<config>/hooks/` and test against a real install layout.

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
- Why fragile: Escaped one-liners that grep the raw JSON tool input; the secret-scan and uninstall bugs both come from this.
- Safe modification: Move logic into script files under `governance/scripts/` and test each by executing it.
- Test coverage: `tests/governance-install.test.cjs` covers merge behavior with stand-in commands, not the secret scan.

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

No runtime dependencies; dev dependencies are `c8` 11.0.0 and `esbuild` 0.28.1 (`package.json`). `npm audit` was not run for this analysis, and no CI step for it exists in `.github/workflows/test.yml` (it is a deferred item in `tasks/todo.md`).

## Test Coverage Gaps

**Install and uninstall outcomes on user-owned content (High):**
- What's not tested: Uninstall with a customized `CLAUDE.md` or context guide; governance hook removal; reinstall after removing a permission.
- Files: `bin/lib/governance.js`
- Risk: Data loss and leftover blocking hooks, as listed above.
- Priority: High

**Behavior of shipped hook commands (High):**
- What's not tested: Executing the secret-scan command against staged input.
- Files: `governance/templates/global/settings-hooks.json`
- Risk: A guard reports active but does nothing.
- Priority: High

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
