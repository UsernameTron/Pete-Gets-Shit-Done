=== GSD DEPENDENCY AUDIT REPORT ===
Generated: 2026-12-22T20:30:17Z
Scope: npm (package.json, package-lock.json lockfileVersion 3)
Project root: /Users/cpconnor/Pete-Gets-Shit-Done

--- SUMMARY ---
Overall verdict: PASS
Security: PASS - 0 critical, 0 high, 0 moderate, 0 low
Staleness: PASS - 0 packages flagged
Licenses:  PASS - 0 packages flagged (LICENSE-POLICY.md applied)
Production: 0 (dev-only project)

--- SECURITY FINDINGS ---
(none)

--- STALENESS FINDINGS ---
(none)

--- LICENSE FINDINGS ---
(none)

--- TOOL STATUS ---
npm: 10.9.4 present. npm audit --package-lock-only --json and npm outdated --package-lock-only --json succeeded on first attempt, no retries needed.

--- RECOMMENDATIONS ---
1. No action required. Re-run this audit after any change to package.json or package-lock.json.

=== END REPORT ===

## DETAILED FINDINGS

Project structure
- Manifest type: npm. package.json declares only devDependencies: c8@^12.0.0 and esbuild@^0.28.1. It has no dependencies, peerDependencies, or optionalDependencies key. It also has an overrides block pinning glob@^14.0.6 and minimatch@^11.0.8.
- package-lock.json is lockfileVersion 3 and locks 83 packages excluding the root. Every lockfile entry is marked dev. npm's "prod: 1" value in its audit metadata does not correspond to any non-dev lockfile entry and was not treated as a production dependency.
- No other supported manifests at the root or one level deep (checked for pnpm, yarn, pyproject, requirements, poetry, uv, Cargo, go, Gemfile, composer).
- node_modules is not installed in this worktree. The audit ran against the lockfile only (--package-lock-only), so no install was performed.

Security
- npm audit --package-lock-only --json: exit 0. auditReportVersion 2. Metadata reports 0 info, 0 low, 0 moderate, 0 high, 0 critical, 0 total.
- Coverage is limited to the npm advisory database as queried by npm audit.

Version currency
- c8: locked 12.0.0. Registry latest 12.0.0.
- esbuild: locked 0.28.2. Registry latest 0.28.2.
- npm outdated --package-lock-only --json returned an empty object: no direct dependency is behind its registry latest.
- Overrides: glob locked 14.0.9 (override ^14.0.6); minimatch locked 11.0.21 (override ^11.0.8). Both are transitive and dev-only. Not flagged.

Licenses (83 locked packages, license values read from the lockfile's license fields)
- MIT: 61 (includes all 25 @esbuild/* platform binaries)
- ISC: 13
- BSD-3-Clause: 3 (istanbul-lib-coverage, istanbul-lib-report, istanbul-reports)
- BlueOak-1.0.0: 6 (glob, minimatch, lru-cache, path-scurry, minipass, @isaacs/nonrecursive-glob-match). Allowed under LICENSE-POLICY.md for this dev-only scope.
- No GPL, AGPL, LGPL, MPL, EPL, SSPL, BSL, UNLICENSED, or missing-license packages in the tree.

Audit confidence
- Security: high. Structured JSON from a live npm advisory lookup on 2026-12-22.
- Staleness: high. Both direct dependencies checked against npm outdated and a registry lookup.
- Licenses: high. All 83 entries resolved to a license value.

=== END REPORT ===
