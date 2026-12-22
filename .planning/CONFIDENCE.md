---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-22
---
# Confidence Report

Swept on `aeb48e2` (main after PR #111), the second sweep of 2026-12-22. v3.1 CONDUCTOR is still in planning, with no executed phases, so there are no 4D phase scores.

| Leg | Surface | Result | Detail |
|-----|---------|--------|--------|
| 1 | Planning health | PASS | `validate health`: healthy, 0 errors, 0 warnings |
| 2 | Quality audits | WARN | 0 blocking / 1 warning. Deps FLAG on licenses only: 6 dev-only packages use BlueOak-1.0.0, which is not on the auditor's default allowlist. Security 0 advisories, staleness 0. Agents PASS: 17/17, 0 findings. UAT: 0 items. validate-phase skipped (no executed phase) |
| 3 | Build/test/lint | PASS | 3,126/3,126 tests (621 suites); 95.79% lines / 86.49% branches; `coverage:check` PASS; doc-drift 36/36; doc links valid; `build:hooks` PASS; lint not configured |
| 4 | Codebase map | PASS | All 7 `.planning/codebase/*.md` refreshed for PRs #108 to #111; `repo-map.txt` not regenerated |
| 5 | Docs | PASS | Drift fixed: 1 file (`.planning/PROJECT.md` test and coverage stats). Checked inline, not through `/gsd:sync-docs` |
| 6 | Repo cleanliness | WARN | 0 untracked, 0 gone branches, 0 files > 5 MB, 0 orphans, 0 debug files; 50 TODO/FIXME/XXX hits in tracked files outside `.planning/` (info only), none of them a code comment marker |

## Closed since the last sweep

- Update paths installed upstream npm over this fork (PR #108)
- Dev-dependency advisories (PR #109); `npm audit` now reports 0
- Secret scan could not see `git commit -a` or pathspec commits (PR #110)
- Two secret-scan pattern lists, one with no ignore file (PR #111)

## Ranked fixes

1. **Uninstall leaves 9 of the 10 stock governance hooks and all 25 allow rules in `settings.json`** (Leg 4, CONCERNS). `uninstallGovernance` in `bin/lib/governance.js` skips any command containing `.js`, which also matches `.json` and `'*.js'`, and most of its markers match nothing in the template. The existing uninstall test uses stand-in commands, so it does not catch this. Fix: remove entries whose commands equal a template command, and test against the real template.
2. **BlueOak-1.0.0 license flag** (Leg 2). Permissive license on glob, minimatch, lru-cache, path-scurry, minipass and @isaacs/nonrecursive-glob-match, all dev-only. Fix: add a `LICENSE-POLICY.md` that allowlists it, if the license is acceptable.
3. **Leg 6 can never pass** (Leg 6). The workflow scores WARN whenever any TODO string exists, and this repo documents TODO detection, so SHIP-READY is unreachable. Fix: count only comment markers in code, or make the row info-only in the verdict.
4. **Secret patterns are kept in step by hand** (Leg 4, CONCERNS). `get-shit-done/bin/lib/secret-scan.cjs` and `scripts/secret-scan.sh` each hold the list.
