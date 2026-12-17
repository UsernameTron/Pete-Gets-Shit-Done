# Architecture

**Analysis Date:** 2026-12-17

## Pattern Overview

GSD is a file-backed workflow system. A Node.js installer packages Markdown commands, agents and procedures for eight hosts. The host interprets the workflow and calls `get-shit-done/bin/gsd-tools.cjs` for individual operations. Project artifacts under `.planning/` connect these operations across sessions.

- Keep host differences in `bin/lib/runtimes/` and content conversions in `bin/lib/converters/`.
- Keep sequencing and decisions in `get-shit-done/workflows/`. A command such as `commands/gsd/confidence.md` selects the procedure.
- Resolve state through `get-shit-done/bin/lib/core.cjs` so workstream and project paths stay consistent.

## Layers

| Layer | Responsibility and consumers | Dependencies |
|---|---|---|
| Installer | `bin/install.js` collects runtime selections. `bin/lib/install-core.js` dispatches install and removal. | `bin/lib/paths.js`, `bin/lib/manifest.js`, adapters, converters and shared steps. |
| Workflow | `commands/gsd/execute-phase.md` exposes the host command. `get-shit-done/workflows/execute-phase.md` coordinates phase work. | Host tools, CLI context, roles in `agents/` and document formats in `get-shit-done/templates/`. |
| CLI | `get-shit-done/bin/gsd-tools.cjs` parses flags, resolves scope and invokes one handler. Workflows consume its output. | Command tables and CommonJS modules in `get-shit-done/bin/lib/`. |
| Planning operations | `get-shit-done/bin/lib/phase.cjs` handles phases, `state.cjs` synchronizes state and `verify.cjs` checks planning integrity. | Filesystem, frontmatter helpers and shared paths in `get-shit-done/bin/lib/core.cjs`. |
| Host events | The host invokes scripts such as `hooks/gsd-prompt-guard.js` for registered events. | `scripts/build-hooks.js` validates syntax, stamps versions and inlines `lib/injection-patterns.json` into the distributed guard. |

## Data Flow

**Installation**

1. `bin/lib/install-core.js` builds a context for each selected runtime. It uses `bin/lib/paths.js` to select the global directory or a project-local destination.
2. `bin/lib/manifest.js` compares installed files with `gsd-file-manifest.json` and saves changed copies in `gsd-local-patches/`. The installer cleans orphaned files and invokes the adapter.
3. Each adapter installs commands or skills, then calls `installPayload` in `bin/lib/install-steps.js`. This copies the core, agents and metadata, invokes the selected hook installer, clears stale update data and records file hashes. Governance and optional scaffolding follow.
4. `bin/lib/runtimes/claude.js` loads settings and calls `bin/lib/settings-hooks.js` to register events. Gemini and Antigravity use different tool event names. OpenCode copies hooks without registering them in settings. Cursor, Windsurf and Copilot use skills without that settings flow.

**Codex startup and removal**

1. `bin/lib/paths.js` uses `.codex/` under the project for local installs. Global installs prefer `--config-dir`, then `CODEX_HOME`, then `~/.codex/`.
2. `bin/lib/runtimes/codex.js` installs prefixed skills. Its payload callback copies `hooks/dist/gsd-check-update.js` to `get-shit-done/hooks/gsd-check-update.cjs` under the selected root before manifest generation. The extension selects CommonJS without rewriting the host's package metadata.
3. `bin/lib/codex-config.js` generates agent TOML files and merges role declarations into `config.toml`. `bin/lib/codex-hooks-feature.js` checks explicit hook preferences and identifies installer-owned blocks. The adapter writes an enabled command under `[[hooks.SessionStart]]` and `[[hooks.SessionStart.hooks]]`, or uses `hooks.json` for an existing JSON layer or incompatible TOML arrays. Hook trust remains a host decision.
4. When invoked, `hooks/gsd-check-update.js` recognizes the installed Codex filename and resolves the root from the script directory. Its background process reads `get-shit-done/VERSION` and writes `cache/gsd-update-check.json` in that root, even from a different working directory. It checks the configured local package or fork checkout before an npm fallback.
5. On removal, `bin/lib/runtimes/codex.js` removes the matching JSON registration, cache, skills and GSD agent configuration. `bin/lib/uninstall-steps.js` removes shared artifacts. Keep user handlers, settings and following tables intact.

**Confidence sweep**

1. `commands/gsd/confidence.md` forwards arguments to `get-shit-done/workflows/confidence.md`. The procedure obtains milestone context through `init milestone-op` in `get-shit-done/bin/lib/init.cjs`.
2. `get-shit-done/workflows/quality-sweep.md` combines health, acceptance items and independent audits. `get-shit-done/bin/lib/verify.cjs` handles health and `get-shit-done/bin/lib/uat.cjs` scans for unresolved acceptance items.
3. For repository cleanliness, `get-shit-done/workflows/confidence.md` runs the installed `get-shit-done/bin/lib/confidence-markers.cjs` directly with the target project root as its working directory. It uses Git to enumerate tracked and visible untracked files, reads their working copies and checks source comments and explicit Markdown tasks. The scanner tracks nested JavaScript template substitutions and shell heredoc delimiters across lines. Each matching line contributes one finding with a relative path, one-based line number and marker.
4. The workflow combines these verdicts with `get-shit-done/references/build-verification.md`, codebase maps, documentation checks and repository status in `.planning/CONFIDENCE.md`. Shipping requires a separate decision.

**State management**

- `get-shit-done/bin/gsd-tools.cjs` checks the selected directory for `.planning/` before resolving a linked worktree. Workstream selection prefers `--ws`, then `GSD_WORKSTREAM`, then `.planning/active-workstream`.
- Use `planningPaths` in `get-shit-done/bin/lib/core.cjs`. State, roadmap, requirements and phases follow the workstream. Project description and configuration stay at the shared root.
- Route state updates through `writeStateMd` in `get-shit-done/bin/lib/state.cjs`. It synchronizes frontmatter and attempts a best-effort file lock.

## Key Abstractions

- **Runtime adapter.** Each `RUNTIMES` entry in `bin/lib/install-core.js` exposes `install(ctx)` and `uninstall(ctx)`. Unrecognized runtime keys fall back to the Claude layout.
- **CLI handler.** The `COMMANDS` table in `get-shit-done/bin/gsd-tools.cjs` maps keys to handlers or subcommand tables. Follow `VALIDATE_SUBCOMMANDS` to pass parsed options to a domain function.
- **Agent scope.** `agents/gsd-verifier.md` defines general, plan, integration and Nyquist verification scopes. Match the scope to the artifact.
- **Output contract.** `output` in `get-shit-done/bin/lib/core.cjs` emits JSON or a requested raw value when supplied. Resolve the `@file:` reference normally returned for JSON over 50,000 characters before parsing.

## Entry Points

| Trigger | Source | Responsibility |
|---|---|---|
| Package executable | `package.json` and `bin/install.js` | Select operation, scope and runtime. |
| Clone setup | `bin/setup-from-clone.js` | Coordinate dependencies, hook build and Claude installation. |
| Host command | `commands/gsd/confidence.md` | Select a procedure and pass arguments. |
| CLI invocation | `get-shit-done/bin/gsd-tools.cjs` | Dispatch one project operation. |
| Confidence leg 6 | `get-shit-done/bin/lib/confidence-markers.cjs` | Return JSON with `count` and `findings` for the workflow to evaluate. |
| Planning write | `hooks/gsd-prompt-guard.js` | Process JSON on stdin and return a decision when registered by the host. |

## Error Handling

- In `get-shit-done/workflows/confidence.md`, a positive marker count triggers a warning. A failed scan or missing or invalid JSON fails the leg. Keep the error visible when building the scorecard.
- `get-shit-done/bin/lib/core.cjs` provides `GsdError` with a code, context and cause. Its `error` helper writes to stderr and exits with status 1. A failed temporary output write marks truncated data with `__GSD_TRUNCATED__`.
- Check the health result in `get-shit-done/bin/lib/verify.cjs` for healthy, degraded or broken state. `get-shit-done/bin/lib/uat.cjs` returns a skip reason when the phases directory is absent. An existing empty directory yields an empty audit.
- `bin/lib/install-steps.js` checks accumulated copy failures before writing the manifest. `bin/lib/runtimes/codex.js` rejects malformed hook JSON before rewriting that file. `bin/lib/toml.js` rejects incomplete dotted paths so cleanup can preserve malformed lines.

## Cross-Cutting Concerns

- **Logging.** Use `debugLog` in `get-shit-done/bin/lib/core.cjs` for diagnostics enabled by `GSD_DEBUG`. Reserve stdout for machine-readable results.
- **Validation.** Reuse path, argument, JSON and display helpers in `get-shit-done/bin/lib/security.cjs`. Validate workstream names before resolving paths as in `get-shit-done/bin/gsd-tools.cjs`.
- **Authentication.** `get-shit-done/bin/lib/harden-repo.cjs` checks GitHub CLI authentication and resolves repository identity before remote operations.

---

*Architecture analysis: 2026-12-17*
