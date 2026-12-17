---
verdict: SHIP-READY
score: n/a
generated: 2026-12-17
---
# Confidence Report

**SHIP-READY for the local repair branch.** All six checks passed. The sweep stopped at the shipping gate.

Branch `fix/gsd-confidence-20261215` · Tested candidate `b90fdad` · Previous sweep `f22c3ed`

| Leg | Surface | Result | Evidence |
|---|---|---|---|
| 1 | Planning health | PASS | Healthy. Zero errors, warnings or outstanding UAT items. |
| 2 | Quality audits | PASS | Zero dependency advisories, staleness or license findings. All six roster checks passed across 17 agents. |
| 3 | Build and test | PASS | 3,095 main tests and 133 end-to-end tests passed on both Node versions. All 137 governance checks passed. |
| 4 | Codebase map | PASS | Seven maps refreshed and verified. The separate repo-map.txt stayed byte-for-byte identical. |
| 5 | Documentation | PASS | Test totals and coverage synchronized. All 36 numeric claims and 297 internal links passed. |
| 6 | Repository cleanliness | PASS | Zero actionable markers and zero findings on the other cleanliness checks. |
| 7 | Scorecard | SHIP-READY | No failed legs, warnings or blocking findings. |

## Scanner regression evidence

- Five new tests cover nested JavaScript and TypeScript substitutions, braces in strings and regexes, escaped template delimiters, queued shell heredocs, quoted delimiters, tab stripping and escaped newlines. The shell tests include an outer heredoc pending while a quoted command substitution reads an inner heredoc.
- Independent probes exercised the packaged and installed Codex workflows from a separate Git checkout. On each Node version, both found all five seeded comments, ignored the 50 previously identified false positives and reported failure outside Git. The installed Codex scanner and repository scanner have identical bytes.
- The scanner processes source as text. Heredoc bodies are treated as data, including command substitutions embedded in expandable bodies.

## Verification

| Check | Node 20.20.2 | Node 22.21.1 |
|---|---:|---:|
| Main suite | 3,095 of 3,095 | 3,095 of 3,095 |
| End-to-end suite | 133 of 133 | 133 of 133 |
| Overall line coverage | 95.82% | 95.82% |
| Scanner line coverage | 99.17% | 99.17% |
| Security module line coverage | 100% | 100% |
| Coverage thresholds, hook build and Codex startup fixtures | PASS | PASS |
| Full and production-only npm audits | 0 advisories | 0 advisories |

Both coverage summaries include the same 70 files. Thresholds remain 90% overall, 80% per file and 95% for the security module. The 12 smoke tests are included in the end-to-end total. The isolated checks used disposable test directories on macOS.

`build-verification: PASS`

## Limits and preservation

- The scanner recognizes common lexical forms. Bash numeric ANSI-C delimiter escapes, legacy arithmetic syntax and unpaired `case` labels inside quoted substitutions remain outside the verified cases.
- v3.1 CONDUCTOR remains in planning. No phase has executed, so phase validation and the architecture score are unavailable. Dedicated lint and type-check scripts are absent. The optional deep audit, Windows execution, remote CI and live Codex startup were outside this run.
- All seven original files remain untracked and match the SHA-256 hashes recorded at the start of this turn. Their private Git exclusions match too. The current `AGENTS.md` differed from the December 15 snapshot before this work began and was preserved as found.

**Release status**  Stopped before shipping. No push, merge, tag, publication or milestone finalization.
