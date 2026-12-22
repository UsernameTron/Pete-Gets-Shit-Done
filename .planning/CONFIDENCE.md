---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-22
---
# Confidence Report

Fifth sweep of 2026-12-22 (second with `--deep`), on `chore/confidence-sweep-2026-12-22e` with the installer fix `308f60f` merged in (main is `8951c89`; the fix is not yet on main). v3.1 CONDUCTOR is still in planning with no executed phases, so there are no 4D phase scores. Every core leg passes and the installer bug from the previous sweep is fixed; the verdict stays FIX-FIRST because the three `--deep` warnings are unchanged. The dependency, ecosystem and crew reports carry forward from the previous sweep: `agents/`, `commands/`, `get-shit-done/workflows/`, `plugins/`, `hooks/` and `package.json` are byte-identical to it, and `npm audit` was re-run (0 vulnerabilities). Health, UAT, the full test suite, coverage, doc checks and cleanliness were re-run on the merged tree.

| Leg | Surface | Result | Detail |
|-----|---------|--------|--------|
| 1 | Planning health | PASS | `validate health`: healthy, 0 errors, 0 warnings, 0 repairable |
| 2 | Quality audits | WARN | 0 blocking / 3 warnings (all from the `--deep` group). Core legs: deps PASS, agents PASS, UAT 0 outstanding, health healthy |
| 3 | Build/test/lint | PASS | `build-verification: PASS`. Tests 3,129/3,129 across 621 suites; coverage 95.79% lines; `coverage:check` passes all three thresholds; `check-doc-drift` 36/36 claims; `validate-doc-links` with the CI exclusions: 401 links valid. Lint and type-check SKIPPED (none defined) |
| 4 | Codebase map | PASS | ARCHITECTURE.md updated for the installer fix (Known Gaps entry removed); the other six docs were refreshed in the previous sweep and their sources are unchanged |
| 5 | Docs | PASS | clean. CHANGELOG carries the fix entry; `check-doc-drift` 36/36 |
| 6 | Repo cleanliness | PASS | 0 untracked, 0 gone branches, 0 files over 5MB, 0 orphans, 0 debug files. 54 TODO/FIXME markers (info only) |

## Quality sweep (deep)

### BLOCKING (0)

### WARNINGS (3)

| # | Source | Finding | Remediation |
|---|--------|---------|-------------|
| W1 | ecosystem-map (dry run) | `.planning/GSD-ECOSYSTEM-MAP.md` is five months stale against its last Drift History row (2026-07-12). Commands 80 → 81 (71 core + 1 engine + 9 ecosystem), workflows 66 → 76, skills 47 → 33, agents 35 → 35. Hook registrations also changed (Stop added in `.claude/settings.json`; `.codex/hooks.json` present). | `/gsd:ecosystem-map` |
| W2 | crew --assess | Two workflows spawn `general-purpose` where a dedicated agent exists or the file forbids it: `get-shit-done/workflows/discuss-phase.md:504` (gsd-advisor-researcher is never spawned as its own type) and `get-shit-done/workflows/discuss-phase-assumptions.md:295`. Five more delegation sites name no agent type. | `.planning/CREW-ASSESSMENT.md` gaps G1 to G7 |
| W3 | crew --assess | gsd-ecosystem-auditor and gsd-validator-hub (`target: ecosystem`) overlap on frontmatter and tool-contradiction checks (medium, one-directional). Four agents score 5 or below on structure: gsd-advisor-researcher, gsd-assumptions-analyzer, gsd-validator-hub, gsd-user-profiler. | `.planning/CREW-ASSESSMENT.md` |

### INFO (3)

- Stats: 494 commits since 2026-03-26; v3.1 has 0 phases, 0 plans, 0 requirements tracked.
- Both auditor subagents wrote their reports inside isolated agent worktrees, as did all four mappers. The orchestrator copied the files into the checkout. The workflows assume a shared working directory.
- `get-shit-done/workflows/profile-user.md:12` points at `$HOME/.claude/get-shit-done/agents/gsd-user-profiler.md`, a path that does not exist in the repo or the install.

### Skipped legs

- validate-phase: skipped, no executed phase found
- agent-status: unavailable, `/agent-status` is not installed as a session command

**Verdicts:** health healthy · uat 0 outstanding · deps PASS · agents PASS · validation skipped

## Ranked fixes (FIX-FIRST/BLOCKED only)

1. **`harden-repo --fix` can weaken existing branch protection** (Leg 4, P2 in CONCERNS.md, mapper-reported). `get-shit-done/bin/lib/harden-repo.cjs:303` builds the PUT payload from a fixed field list. Fix: start from current settings and only tighten.
2. **Git guard hooks match `git commit` as a substring** (Leg 4, P2, mapper-reported). `git -C <dir> commit` skips the branch, docs and secret-scan guards. `governance/templates/global/settings-hooks.json:20`. Fix: parse the git subcommand in a script.
3. **Install overwrites and uninstall deletes edited context guides** (Leg 4, P2, mapper-reported). `bin/lib/governance.js:240`, `:417`. Fix: apply the byte-identical-to-template rule already used for CLAUDE.md.
4. **Stale-hook detection never fires** (Leg 4, P2, mapper-reported). `hooks/gsd-check-update.js:70` scans `<config>/get-shit-done/hooks/`; hooks install to `<config>/hooks/`.
5. **Ecosystem map stale** (Leg 2, W1). Run `/gsd:ecosystem-map`.
6. **`general-purpose` fallbacks in discuss workflows** (Leg 2, W2). Name the dedicated agent types.

Items 1 to 4 are open concerns carried in `.planning/codebase/CONCERNS.md`; this sweep did not independently reproduce them.

Fixed since the previous sweep: a partial governance install now exits 1 (`bin/lib/install-steps.js`, commit `308f60f`, covered by `tests/install-lib-branches.test.cjs`).
