---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-22
---
# Confidence Report

Fourth sweep of 2026-12-22 and the first run with `--deep`, on `chore/confidence-sweep-2026-12-22e` cut from main at `8951c89`. v3.1 CONDUCTOR is still in planning with no executed phases, so there are no 4D phase scores. Every core leg passes; the verdict is FIX-FIRST because the deep ecosystem group raised warnings and the map refresh surfaced one unrecorded installer bug.

| Leg | Surface | Result | Detail |
|-----|---------|--------|--------|
| 1 | Planning health | PASS | `validate health`: healthy, 0 errors, 0 warnings, 0 repairable |
| 2 | Quality audits | WARN | 0 blocking / 3 warnings (all from the `--deep` group). Core legs: deps PASS, agents PASS, UAT 0 outstanding, health healthy |
| 3 | Build/test/lint | PASS | `build-verification: PASS`. Tests 3,129/3,129 across 621 suites; coverage 95.79% lines; `coverage:check` passes all three thresholds; `check-doc-drift` 36/36 claims; `validate-doc-links` with the CI exclusions: 401 links valid. Lint and type-check SKIPPED (none defined) |
| 4 | Codebase map | PASS | 6 of 7 docs changed (STRUCTURE.md no drift). CONCERNS.md: 4 resolved concerns removed, 3 added |
| 5 | Docs | PASS | drift fixed: 1 file (`docs/DEVOPS-HANDOFF.md` verified date). Counts, version, test stats and CHANGELOG already current |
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

1. **Installer reports success on a partial governance install** (Leg 4, verified by reading the code). `installGovernanceLayer` runs at `bin/lib/install-steps.js:400`, after the only `ctx.failures` check at `:388`, so the `governance: ...` failures pushed at `:297` are never read. Fix: move the call above the check and add a test.
2. **`harden-repo --fix` can weaken existing branch protection** (Leg 4, P2 in CONCERNS.md, mapper-reported). `get-shit-done/bin/lib/harden-repo.cjs:303` builds the PUT payload from a fixed field list. Fix: start from current settings and only tighten.
3. **Git guard hooks match `git commit` as a substring** (Leg 4, P2, mapper-reported). `git -C <dir> commit` skips the branch, docs and secret-scan guards. `governance/templates/global/settings-hooks.json:20`. Fix: parse the git subcommand in a script.
4. **Install overwrites and uninstall deletes edited context guides** (Leg 4, P2, mapper-reported). `bin/lib/governance.js:240`, `:417`. Fix: apply the byte-identical-to-template rule already used for CLAUDE.md.
5. **Stale-hook detection never fires** (Leg 4, P2, mapper-reported). `hooks/gsd-check-update.js:70` scans `<config>/get-shit-done/hooks/`; hooks install to `<config>/hooks/`.
6. **Ecosystem map stale** (Leg 2, W1). Run `/gsd:ecosystem-map`.
7. **`general-purpose` fallbacks in discuss workflows** (Leg 2, W2). Name the dedicated agent types.

Items 2 to 5 are open concerns carried in `.planning/codebase/CONCERNS.md`; this sweep did not independently reproduce them.
