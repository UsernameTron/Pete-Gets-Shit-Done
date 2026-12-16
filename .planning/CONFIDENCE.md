---
verdict: FIX-FIRST
score: n/a
generated: 2026-12-15
---
# Confidence Report

**All five original findings are resolved.** The standard sweep returns **FIX-FIRST** because the cleanliness rule flags 50 text matches. Review found zero unfinished source comments. No release action was taken.

Local branch `fix/gsd-confidence-20261215` · Candidate `a6f2339` · Base `40f539f`

| Leg | Surface | Result | Evidence |
|---|---|---|---|
| 1 | Planning health | PASS | Healthy, zero errors or warnings and zero outstanding UAT items. |
| 2 | Quality audits | PASS | Both auditors passed. Zero blocking items, warnings or informational findings. |
| 3 | Build and test | PASS | Both supported Node versions passed 3,084 main and 133 end-to-end tests. The generated Codex command ran in both installation scopes. |
| 4 | Codebase map | PASS | All seven Markdown maps refreshed and checked. The separate repo-map.txt file is unchanged. |
| 5 | Documentation | PASS | Five documents synchronized. All 36 numeric claims and 297 internal links passed. |
| 6 | Repository cleanliness | WARN | Clean Git status. The workflow’s raw scan matched 50 lines across 28 files, unchanged from the base. |
| 7 | Scorecard | FIX-FIRST | One warning, no failed legs. No phase score is available. |

## Ranked finding

1. **Cleanliness rule, leg 6.** The table in the confidence workflow describes TODO, FIXME and XXX counts as informational. Its verdict rule assigns WARN when these are the only nonzero counts. This run applies that rule to the raw count. Two matches are uses of the identifier `TODO_SUBCOMMANDS`. The other 48 occur in documentation, examples, templates, detection rules or fixture data. Every matching line was compared with the base revision. Keep the examples intact. A future change to the workflow could distinguish unfinished source comments from text used to describe or test the scanner.

## Five verified repairs

| Original finding | Resolution and verification |
|---|---|
| Coverage dependencies | The lockfile selects cross-spawn 7.1.2 and semver 7.8.6. Only test-exclude 8.0.0 overrides glob and minimatch. Full and production-only npm audits each returned zero vulnerabilities on Node 20 and 22. Both installs selected the same 69 coverage files as the baseline. |
| Codex startup | The installer stages the stamped CommonJS script at `get-shit-done/hooks/gsd-check-update.cjs` before generating the manifest. Nested SessionStart registration, existing JSON hooks, explicit opt-outs, cache isolation, reinstall and removal have regression coverage. An independent CLI probe parsed the generated TOML, executed the registered command from a different directory, and confirmed that a user profile survived removal. |
| Stale audit rules | The two installed Codex skill briefs now match the repository’s permission rubric. All 17 source agents passed six checks. Nine installed Claude copies matched directly and eight matched after path normalization. No permissions or trust state changed. |
| Local files | All seven files remain untracked in the original checkout. Their SHA-256 hashes match the pre-repair values. Exactly seven root-anchored entries in the local Git exclude file suppress them. Five neighboring path controls remained visible. Removing that dated block restores visibility. The shared ignore file is unchanged. |
| TOML parsing | Incomplete paths no longer identify managed keys or tables. Cleanup preserves malformed user lines, literal dotted table names and unowned agent settings. LF and CRLF tests cover merge, reinstall and removal. |

## Verification

Two isolated local clones used disposable home directories on macOS. The tested implementations, hooks, dependency manifests and test files were compared byte for byte with the repair branch. The fresh quality reports are in the evidence bundle. Historical reports in the checkout did not supply the verdict.

| Check | Node 22.21.1 | Node 20.20.2 |
|---|---:|---:|
| Main tests under coverage | 3,084 of 3,084 | 3,084 of 3,084 |
| End-to-end tests | 133 of 133 | 133 of 133 |
| Line coverage | 95.78% | 95.78% |
| Branch coverage | 86.74% | 86.76% |
| Function coverage | 98.63% | 98.63% |
| Lowest file, lines | 88.42% | 88.42% |
| Security module, lines | 100% | 100% |
| Hook build and startup probe | PASS | PASS |

- All existing thresholds passed at 90% overall, 80% per file and 95% for the security module. The two test-exclude overrides exceed the parent’s declared major ranges. Reassess them when upgrading that package.
- Node 22 also passed the standalone main suite, all 12 smoke tests within the end-to-end suite and 137 governance checks in five scripts. Repeated runs are counted once.
- README.md, CLAUDE.md, CHANGELOG.md, docs/DEVOPS-HANDOFF.md and .planning/PROJECT.md were synchronized. A stale README total failed the first drift check. The corrected check passed all 36 claims across three files. The CI link checker covered 604 files.
- No visible untracked files, stale local upstream references, tracked files over 5 MiB, orphaned absorbed directories or unresolved debug files were found.
- `build-verification: PASS`

## Scope and limits

v3.1 CONDUCTOR remains in planning. No executed phase has a summary or a 4D verification score, so phase validation was skipped. The project defines no separate lint or type-check command. The optional deep audit, remote CI, Windows execution and live Codex startup were outside this run. Any live hook review remains under user control.

The two installed audit briefs and the private Git exclusions are local to this machine. A reinstall from an older skill bundle could restore the previous rubric. The source fixes, tests, maps and documentation are on the repair branch. Main remains at `40f539f`.

**Release decision**  Stopped at the user’s request. No push, merge, tag, publication or milestone finalization.
