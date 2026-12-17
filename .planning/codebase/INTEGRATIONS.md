# External Integrations

**Analysis Date:** 2026-12-17

## APIs & External Services

**Repository operations**

- `get-shit-done/bin/lib/core.cjs` calls local Git through `execGit`. `get-shit-done/bin/lib/harden-repo.cjs` uses the authenticated GitHub CLI to identify the repository and inspect branch protection. Its enforcement path can change remote settings.
- `get-shit-done/bin/lib/confidence-markers.cjs` calls `git ls-files` with an argument array and NUL-delimited output to find tracked and nonignored untracked paths. It reads working files and returns JSON with a count and the path, line and marker for each finding. `get-shit-done/workflows/confidence.md` treats a failed scan or invalid output as a failed cleanliness check. Keep the scanner path trusted and the working directory set to the repository being assessed.
- `get-shit-done/workflows/ci-watch.md` reads GitHub Actions runs and failed logs with `gh run`. `get-shit-done/workflows/ship.md` uses `gh pr` to create and edit pull requests. Keep shipping separate from read-only checks.

**Research**

- The `websearch` route in `get-shit-done/bin/gsd-tools.cjs` calls `cmdWebsearch` in `get-shit-done/bin/lib/commands.cjs`. It uses Node fetch against `api.search.brave.com/res/v1/web/search` with `BRAVE_API_KEY` in a subscription header. Missing authorization returns an unavailable result.
- `agents/gsd-research-orchestrator.md` declares host search and fetch tools and MCP access to Context7, Firecrawl and Exa. Tool declarations describe capabilities. A working connection depends on the host.

**Version and dependency checks**

- `hooks/gsd-check-update.js` reads the local fork manifest, optionally overridden by `GSD_UPDATE_SOURCE`. If it cannot determine a local version, it can query npm for the upstream package version. Compare this fork against its own checkout.
- `agents/gsd-dependency-auditor.md` specifies registry-backed npm audit checks. The lockfile in `package-lock.json` contains development tooling and its transitive dependencies.

## Data Storage

**Databases**

- No database driver or database service is required by `package.json`. The CLI persists project state through Node filesystem operations in `get-shit-done/bin/lib/state.cjs` and `get-shit-done/bin/lib/core.cjs`.

**File Storage**

- Use `planningPaths` in `get-shit-done/bin/lib/core.cjs`. The project and config remain in the root `.planning/`. State, roadmap, phases and requirements can resolve under `.planning/workstreams/<name>/` when a workstream is selected.
- `get-shit-done/bin/lib/history.cjs` stores execution records in `.planning/history/executions.jsonl`. `get-shit-done/bin/lib/checkpoint.cjs` uses `CHECKPOINT.json` for session recovery. Check `.gitignore` before expecting runtime state in a clone.

**Caching**

- The detached update process in `hooks/gsd-check-update.js` uses the installed Codex `.cjs` script location to find `get-shit-done/VERSION` and write `cache/gsd-update-check.json` in the same target. A custom `CODEX_HOME` and a project `.codex/` can have separate caches.
- For the `.js` hook, `hooks/gsd-check-update.js` checks project and global metadata and writes the cache under the detected global configuration directory. Set `GSD_UPDATE_SOURCE` to a local `package.json` in isolated checks and wait for the background writer before reading the result.

## Authentication & Identity

**Auth Provider**

- GitHub operations inherit the user's GitHub CLI session. `get-shit-done/bin/lib/harden-repo.cjs` checks authentication and resolves owner and name with `gh repo view`. A clone's local remote alone does not prove GitHub access.
- Research credentials belong to the host or provider environment. `get-shit-done/bin/lib/init.cjs` checks availability during project initialization. Verify each caller separately, as the Brave client in `get-shit-done/bin/lib/commands.cjs` reads the environment directly.

## Monitoring & Observability

**Error Tracking**

- `get-shit-done/bin/lib/core.cjs` sends structured diagnostic context to stderr when `GSD_DEBUG` is set. No hosted error tracker is declared in `package.json`.

**Logs**

- `hooks/gsd-spawn-tracker.js` and `hooks/gsd-cost-tracker.js` append local JSONL records to `~/.claude/metrics/spawns.jsonl` and `~/.claude/metrics/costs.jsonl`. Cost entries are estimates tied to reported usage.

## CI/CD & Deployment

**Hosting**

- `bin/lib/install-core.js` selects a local coding host and installation directory. Claude, Gemini and Antigravity use `bin/lib/settings-hooks.js` to register their hooks in `settings.json`. `bin/lib/runtimes/opencode.js` copies the bundles but does not register settings hooks.
- `bin/lib/runtimes/codex.js` installs only the update hook from `hooks/dist/gsd-check-update.js`. Its `SessionStart` command points to `get-shit-done/hooks/gsd-check-update.cjs`. Codex hook trust is reviewed separately in `/hooks`.

**CI Pipeline**

- `.github/workflows/test.yml` runs on main pushes, pull requests targeting main and manual dispatch. It covers Node tests, coverage, governance and link validation. The Ubuntu Node 22 job checks doc drift and uploads LCOV output.
- `.github/workflows/security-scan.yml` checks pull requests targeting main for prompt injection, obfuscation, exposed secrets and tracked coverage output. `.github/workflows/auto-label-issues.yml` applies the `needs-triage` label to new issues.
- No hosted application deployment job appears in `.github/workflows/`. These definitions establish configured checks only.

## Environment Configuration

**Required env vars**

- Local planning commands use filesystem configuration in `get-shit-done/bin/lib/core.cjs`. Optional controls include `GSD_WORKSTREAM` and `GSD_DEBUG`. Runtime path overrides include `CLAUDE_CONFIG_DIR` and `CODEX_HOME` in `bin/lib/paths.js`.
- `bin/lib/paths.js` resolves global Codex installs through `--config-dir`, then `CODEX_HOME`, then `~/.codex/`. Local installs use the project `.codex/`. `bin/lib/codex-hooks-feature.js` respects explicit `features.hooks` and legacy `features.codex_hooks` opt-outs.

**Secrets location**

- `get-shit-done/bin/lib/config.cjs` detects the presence of `BRAVE_API_KEY`, `FIRECRAWL_API_KEY` and `EXA_API_KEY` or associated user files under `~/.gsd/`. Keep values outside project maps, reports and Git.

## Webhooks & Callbacks

**Incoming**

- Host applications invoke local hooks. For example, `hooks/gsd-prompt-guard.js` consumes JSON on stdin before writes and can return a deny decision on stdout. No inbound HTTP listener was identified in `bin/`, `get-shit-done/bin/` or `hooks/`.
- Fresh Codex registration in `bin/lib/runtimes/codex.js` uses `[[hooks.SessionStart]]` and `[[hooks.SessionStart.hooks]]` with a command handler in `config.toml`. The adapter uses `hooks.json` when that file exists or TOML cannot accept the nested array. Retain unrelated commands on reinstall and removal.

**Outgoing**

- The Brave request in `get-shit-done/bin/lib/commands.cjs` and GitHub operations in `get-shit-done/bin/lib/harden-repo.cjs` are client calls. No general outbound webhook dispatcher was identified in those runtime directories.

---

*Integration audit: 2026-12-17*
