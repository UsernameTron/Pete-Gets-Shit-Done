# Codebase Concerns

**Analysis Date:** 2026-12-17

## Tech Debt

**Duplicated agent audit rules**

- `agents/gsd-ecosystem-auditor.md` defines the repository checks. The Codex installations of `gsd-audit-agents/SKILL.md` and `gsd-ecosystem-map/SKILL.md` each embed a copy of that rubric.
- Both installed briefs agree on permission checks. The independent audit covers 17 agents. Nine Claude copies match exactly and eight match after normalizing installation paths.
- Recheck both briefs after refreshing local skills. Keep the checks for contradictory permissions, missing restrictions on shell-enabled roles and unrestricted wildcards. Treat an intentional Edit grant and a grant limited to one MCP server according to their declared scope.

**Shared command helpers**

- `get-shit-done/bin/lib/init.cjs` and `get-shit-done/bin/lib/core.cjs` each exceed 1,700 lines. Their shared path and state helpers affect multiple CLI commands.
- Keep behavioral changes in the narrowest shared helper. Exercise both root and workstream paths when changing planning-directory resolution.

## Known Bugs

**Codex registration and TOML regression status**

- Fresh local and global CLI fixtures on Node 20 and 22 run the generated SessionStart command, check the cache, reinstall and remove GSD while retaining a user profile. `bin/lib/runtimes/codex.js` copies the stamped `hooks/dist/gsd-check-update.js` to `get-shit-done/hooks/gsd-check-update.cjs` under the selected Codex directory.
- `bin/lib/toml.js` rejects incomplete dotted assignments and table headers. `bin/lib/codex-config.js` identifies managed agent tables by their individual key segments. A literal `["agents.gsd-personal"]` table belongs to the user.
- Keep the LF and CRLF preservation cases in `tests/install-lib-branches.test.cjs`. The parser leaves malformed user text in place. A user configuration can still be invalid TOML after installation.

## Security Considerations

**Hook ownership and trust**

- `bin/lib/codex-hooks-feature.js` respects explicit opt-outs, including the legacy feature name. `bin/lib/runtimes/codex.js` uses nested SessionStart tables or the JSON layer when applicable. Preserve unrelated handlers and trust decisions through upgrades and removal.
- `hooks/gsd-check-update.js` resolves the Codex version and cache from its own installation directory. Supply a local package manifest through `GSD_UPDATE_SOURCE` in fixtures to avoid the npm fallback.
- Review new or changed hooks in the host. A successful fixture verifies command execution under a test shell. It provides no evidence of trust in a live installation.

**Local operator files**

- Seven operator files are preserved by exact entries in the original repository's private `.git/info/exclude`. They remain untracked and are absent from a new clone. The shared `.gitignore` does not supply those rules.
- For local comparisons, use `git check-ignore -v` and verify the original hashes separately. A clean status alone cannot establish preservation of ignored files.

## Performance Bottlenecks

**Documentation measurement**

- `scripts/check-doc-drift.cjs` can start the full top-level suite when `coverage/test-stats.json` is absent. The subprocess has a 120-second timeout and a 16 MiB output limit.
- When reusing counts, derive them from the same successful candidate run. Discard stale counts before collecting new evidence. The checker accepts an existing count file independently of the coverage timestamp.

## Fragile Areas

**Unfinished work markers**

- Leg 6 of `get-shit-done/workflows/confidence.md` uses `get-shit-done/bin/lib/confidence-markers.cjs` from the runtime. Run it at the target Git root. The helper reads tracked and visible untracked working files, skips ignored untracked paths and fixtures, and reports one finding per matching line. A finding triggers a warning. Discovery errors or invalid output fail the leg.
- The scanner recognizes comment syntax by language and explicit Markdown tasks outside fenced examples. It checks JavaScript template substitutions for comments while skipping literal template text. It treats shell heredoc bodies as data, including command substitutions inside an expandable body, and resumes scanning after their delimiters. Review ambiguous findings at the reported path and line. A clean scan cannot rule out unfinished work without a recognized marker.
- Keep positive and negative cases together in `tests/confidence.test.cjs`. Cover owner-qualified comments, quoted examples, Markdown fences, checked tasks, modified tracked files, Git failures, nested template substitutions and heredoc delimiters. Reproduce ambiguous syntax in a temporary repository before changing the matching rules.

**Hook fixtures mutate tracked files**

- `tests/build-hooks.test.cjs` deletes and regenerates `hooks/dist/`, renames a hook and writes invalid JavaScript to exercise the syntax check.
- Run the main suite, coverage and documentation measurement sequentially in each isolated clone. Clear runtime overrides, use a temporary home and compare hook files with the candidate afterward. The temporary home in `scripts/run-tests.cjs` isolates settings while leaving the checkout writable.

**Installer migration**

- `bin/lib/codex-config.js` and `bin/lib/codex-hooks-feature.js` recognize managed sections in mixed user configuration. Cleanup requires a matching role and a later installer marker before removing legacy `[agents]` defaults. Preserve unmarked user thread limits.
- Retain the upgrade, opt-out, repeated installation, user-handler, malformed JSON and uninstall cases in `tests/codex-config.test.cjs`. Check files under the selected target and preserve adjacent host settings in `bin/lib/uninstall-steps.js`.

## Scaling Limits

**Execution history**

- `get-shit-done/bin/lib/history.cjs` reads the history after each append. Once the count exceeds 1,000 records it retains only the newest 500.
- Export `.planning/history/executions.jsonl` before rotation when a longer audit window is required. Older records disappear from local trend queries.

## Dependencies at Risk

**Coverage discovery**

- `package-lock.json` resolves `cross-spawn@7.1.2` and `semver@7.8.6`. Both development-inclusive and production-only npm audits report zero vulnerabilities.
- The overrides in `package.json` apply only to `test-exclude@8.0.0`. They select `glob@14.0.9` and `minimatch@11.0.13` beyond its declared `^13.0.6` and `^10.2.2` ranges. A change in matching behavior can silently alter the coverage denominator.
- Node 20 and 22 report identical relative paths in `coverage/coverage-summary.json`. The 69 baseline files remain covered alongside `get-shit-done/bin/lib/confidence-markers.cjs`. On the next coverage-tool upgrade, check whether the parent accepts the required versions directly. Compare the file set, dotfiles, negations and exclusions against `.c8rc.json` before removing the overrides. Recheck both npm audits and `npm run coverage:check`.

## Missing Critical Features

**Milestone evidence**

- `.planning/STATE.md` lists v3.1 CONDUCTOR in planning. The phase material in `.planning/milestones/M06-conductor/` supplies no executed phase for a current verification score.
- Keep the phase score unavailable until an executed phase has verification evidence. Test percentages measure a different property.

## Test Coverage Gaps

**End-to-end discovery**

- `.github/workflows/test.yml` runs coverage via `scripts/run-tests.cjs`, which discovers top-level tests. `scripts/run-e2e-tests.cjs` separately discovers end-to-end tests.
- Run `npm run test:e2e` for installer changes. The smoke subset overlaps with that suite. Count each test once.

**Windows and live host behavior**

- The test matrix in `.github/workflows/test.yml` covers Ubuntu and macOS. The Windows command-quoting path in `bin/lib/runtimes/codex.js` has no native execution evidence in this sweep.
- Use a Windows fixture with spaces and shell-sensitive characters when checking that path. Keep host trust review separate from direct execution of the registered command.

---

*Concerns audit: 2026-12-17*
