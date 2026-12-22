=== GSD DEPENDENCY AUDIT REPORT ===
Generated: 2026-12-22T20:09:56Z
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
npm: 10.9.4 present. npm audit --json and npm outdated --json succeeded on first attempt, no retries needed.

--- RECOMMENDATIONS ---
1. No action required. Re-run this audit after any change to package.json or package-lock.json.

=== END REPORT ===

## DETAILED FINDINGS

Project structure
- Manifest type: npm. package.json declares only devDependencies: c8@^12.0.0 and esbuild@^0.28.1. It has no dependencies, peerDependencies, or optionalDependencies key. It also has an overrides block pinning glob@^14.0.6 and minimatch@^11.0.8.
- package-lock.json is lockfileVersion 3 and locks 83 packages excluding the root. npm's "prod: 1" field in its audit metadata does not correspond to any entry in the manifest and was not treated as a production dependency.
- No other supported manifests at the root. node_modules is present locally; the audit ran against the lockfile.

Security
- npm audit --json (fresh run, --package-lock-only): exit 0. Metadata reports 0 info, 0 low, 0 moderate, 0 high, 0 critical, 0 total.

Version currency
- c8: locked 12.0.0. npm outdated reports current.
- esbuild: locked 0.28.2. npm outdated reports current.
- npm outdated --json returned an empty object: no direct dependency is behind its registry latest.
- Overrides: glob locked 14.0.9 (override ^14.0.6); minimatch locked 11.0.21 (override ^11.0.8). Both are transitive and dev-only. Not flagged.

Licenses (83 locked packages; the 25 platform-specific @esbuild binaries are not installed locally, so their license was read from the npm registry)
- MIT: 61 (includes all 25 @esbuild/* binaries)
- ISC: 13
- BSD-3-Clause: 3 (istanbul-lib-coverage, istanbul-lib-report, istanbul-reports)
- BlueOak-1.0.0: 6 (glob, minimatch, lru-cache, path-scurry, minipass, @isaacs/nonrecursive-glob-match). Explicitly allowed in LICENSE-POLICY.md for dev-only scope.
- No GPL, AGPL, LGPL, MPL, EPL, SSPL, BSL, UNLICENSED, or missing-license packages in the tree.

Audit confidence
- Security: high. Structured JSON from a live npm advisory lookup on 2026-12-22.
- Staleness: high. Direct dependencies checked via npm outdated.
- Licenses: high. All 83 entries resolved to a license value.

=== END REPORT ===
