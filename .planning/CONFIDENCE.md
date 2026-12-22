---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-22
---
# Confidence Report

Run on `chore/confidence-sweep-2026-12-22` from `a5fb02d` (main after #103). v3.1 CONDUCTOR is still in planning, with no executed phases, so there are no 4D phase scores.

| Leg | Surface | Result | Detail |
|-----|---------|--------|--------|
| 1 | Planning health | PASS | `validate health`: healthy, 0 errors, 0 warnings |
| 2 | Quality audits | WARN | 0 blocking / 1 warning. Deps FLAG: 5 moderate advisories, all dev-only (semver, glob, minimatch through c8 > test-exclude), 2 stale. Agents PASS: 17/17, 0 findings. UAT: 0 items. validate-phase skipped (no executed phase) |
| 3 | Build/test/lint | PASS | `build:hooks` clean; 3,088/3,088 tests (617 suites); 95.73% lines / 86.41% branches; `coverage:check` PASS; doc-drift 36/36; doc links valid (400 links, 605 files); lint not configured |
| 4 | Codebase map | PASS | All 7 `.planning/codebase/*.md` regenerated |
| 5 | Docs | PASS | Drift fixed in 3 files: PROJECT.md test and coverage stats, CLAUDE.md verified date, CHANGELOG (#92 to #99 entries added) |
| 6 | Repo cleanliness | WARN | 0 untracked, 0 gone branches, 0 files > 5 MB, 0 orphans, 0 debug files; 71 TODO/FIXME/XXX grep hits (info only) |

## Ranked fixes

1. **Governance secret-scan hook never matches** (Leg 4, CONCERNS P1). `governance/templates/global/settings-hooks.json` uses `git diff --cached -S 'a\|b'` without `--pickaxe-regex`, so git searches for the whole string literally. Reproduced: staged `API_KEY="abc"` gives 0 lines; with `--pickaxe-regex -S 'API_KEY|password'` it gives 7. Fix: add `--pickaxe-regex` and use `|`, add a test that runs the hook against a staged fake secret, and migrate existing installs (edited template hooks are not replaced).
2. **`--uninstall` deletes a customized `CLAUDE.md`** (Leg 4, CONCERNS P1). `uninstallGovernance` in `bin/lib/governance.js` deletes any `CLAUDE.md` containing both `Global Claude Code Configuration` and `gsd`. Fix: delete only when byte-identical to the template.
3. **`.github/dependabot.yml` is invalid YAML** (Leg 4). Lines 4 to 6 are over-indented; a YAML parser rejects it at line 4. Fix: indent `directory` and `schedule` to match `package-ecosystem`.
4. **Dev-dependency advisories** (Leg 2). `npm update semver glob` clears two; minimatch and glob need a `package.json` `overrides` entry, then `npm test` and `npm run test:coverage`. Do not run `npm audit fix --force` (it downgrades c8).
5. **TODO markers** (Leg 6, info). 71 grep hits outside `.planning/`; many are documentation about TODO detection.
