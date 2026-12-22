---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-22
---
# Confidence Report

Swept on `a5fb02d`, then re-measured after PR #104 merged (`fa06a61`). v3.1 CONDUCTOR is still in planning, with no executed phases, so there are no 4D phase scores.

| Leg | Surface | Result | Detail |
|-----|---------|--------|--------|
| 1 | Planning health | PASS | `validate health`: healthy, 0 errors, 0 warnings |
| 2 | Quality audits | WARN | 0 blocking / 1 warning. Deps FLAG: 5 moderate advisories, all dev-only (semver, glob, minimatch through c8 > test-exclude), 2 stale. Agents PASS: 17/17, 0 findings. UAT: 0 items. validate-phase skipped (no executed phase) |
| 3 | Build/test/lint | PASS | 3,102/3,102 tests (619 suites); 95.74% lines / 86.42% branches; `coverage:check` PASS; doc-drift 36/36; doc links valid; lint not configured |
| 4 | Codebase map | PASS | All 7 `.planning/codebase/*.md` regenerated; CONCERNS.md and INTEGRATIONS.md updated for PR #104 |
| 5 | Docs | PASS | Drift fixed: PROJECT.md stats, CLAUDE.md verified date, CHANGELOG (#92 to #99 entries) |
| 6 | Repo cleanliness | WARN | 0 untracked, 0 gone branches, 0 files > 5 MB, 0 orphans, 0 debug files; 71 TODO/FIXME/XXX grep hits (info only) |

## Fixed in PR #104

- Governance secret-scan hook never matched (now scans added lines; reinstall upgrades the old command in place)
- `--uninstall` deleted a customized `CLAUDE.md` (now only a byte-identical template copy)
- `.github/dependabot.yml` was invalid YAML

## Ranked fixes

1. **Update paths install upstream npm over this fork** (Leg 4, CONCERNS P1). `get-shit-done/workflows/update.md` runs `npx -y get-shit-done-cc@latest`, `/gsd:update` is installed in `~/.claude/commands/gsd/`, and `hooks/gsd-check-update.js` looks for the fork at `~/projects/Pete-Gets-Shit-Done`, which does not exist, so it falls back to npm. Fix: record the clone path at install time, drop the npm fallback, and make update a pull plus reinstall.
2. **Dev-dependency advisories** (Leg 2). `npm update semver glob` clears two; minimatch and glob need a `package.json` `overrides` entry, then `npm test` and `npm run test:coverage`. Do not run `npm audit fix --force` (it downgrades c8).
3. **Secret scan cannot see `git commit -a` or pathspec commits** (follow-up to PR #104). Move the scan into a tested script run as a git pre-commit hook.
4. **TODO markers** (Leg 6, info). 71 grep hits outside `.planning/`; many are documentation about TODO detection.
