# Architecture

**Analysis Date:** 2026-12-22

## Pattern Overview

**Overall:** Meta-prompting framework. Markdown-as-code (commands, workflows, agents, templates) interpreted by an AI runtime, backed by a deterministic Node.js CLI (`get-shit-done/bin/gsd-tools.cjs`) and a multi-runtime installer (`bin/install.js`). npm package `get-shit-done-cc` 1.30.0 (`package.json`), Node >= 20.

**Key Characteristics:**
- Reasoning lives in markdown prompts (`commands/gsd/*.md`, `get-shit-done/workflows/*.md`, `agents/*.md`). Bookkeeping (state, roadmap, phases, commits, validation) lives in `get-shit-done/bin/lib/*.cjs`, called from prompts through Bash.
- CLI modules follow a test-enforced downward dependency direction (`tests/architecture.test.cjs`).
- One source tree, eight runtimes: claude, opencode, gemini, codex, copilot, antigravity, cursor, windsurf. The installer converts Claude-format files per runtime.
- Imperative install: the installer copies files and edits runtime settings. There is no root `.claude-plugin/`.
- Root `lib/` holds data only (`lib/injection-patterns.json`, `lib/ci-patterns.json`). Runtime code is in `get-shit-done/bin/lib/`.

## Layers

**Command layer (prompts):**
- Purpose: User-facing slash commands `/gsd:<name>` (71 files).
- Location: `commands/gsd/*.md`
- Contains: YAML frontmatter (`name`, `description`, `argument-hint`, `allowed-tools`) plus an objective and `@~/.claude/get-shit-done/workflows/...` includes.
- Depends on: workflows, `get-shit-done/references/`. Some commands are inline with no workflow (e.g. `debug.md`, `set-profile.md`, `join-discord.md`, `thread.md`, `workstreams.md`), marked with a `<!-- workflow-exemption: inline ... -->` comment.
- Used by: the AI runtime.

**Workflow layer (prompts):**
- Purpose: Step-by-step orchestration (76 files).
- Location: `get-shit-done/workflows/*.md`
- Depends on: `gsd-tools.cjs`, `get-shit-done/templates/`, `get-shit-done/references/`, `agents/`
- Used by: commands and other workflows.

**Agent layer (prompts):**
- Purpose: Subagent role definitions spawned by workflows.
- Location: `agents/gsd-*.md` (17). Retired agents in `agents/_archived/`. Project-only agents in `.claude/agents/`.
- Used by: workflows via `Task(subagent_type="gsd-...")`.

**CLI tool layer (code):**
- Purpose: Deterministic operations.
- Location: `get-shit-done/bin/gsd-tools.cjs` (860 lines, routing and flag parsing) and `get-shit-done/bin/lib/*.cjs` (24 modules).
- Module layers per `tests/architecture.test.cjs`:
  - Layer 0: `model-profiles.cjs`, `security.cjs`
  - Layer 1: `core.cjs` (requires only `model-profiles.cjs`)
  - Layer 2: `frontmatter.cjs`, `config.cjs`, `state.cjs`, `history.cjs`
  - Layer 3 (all others, assigned automatically): `checkpoint.cjs`, `commands.cjs`, `daily.cjs`, `harden-repo.cjs`, `init.cjs`, `milestone.cjs`, `phase.cjs`, `profile-output.cjs`, `profile-pipeline.cjs`, `roadmap.cjs`, `secret-scan.cjs`, `template.cjs`, `uat.cjs`, `uat-patterns.cjs`, `uat-runner.cjs`, `verify.cjs`, `workstream.cjs`
- Used by: commands, workflows, agents.

**Installer layer (code):**
- Purpose: Install and uninstall GSD into a runtime config directory.
- Location: `bin/install.js` (359 lines: argv parsing, prompts, dispatch, test-only exports under `GSD_TEST_MODE`) over `bin/lib/`:
  - `install-core.js`: `install()`, `uninstall()`, `installAllRuntimes()`, `finishInstall()`, statusline prompt, `RUNTIMES` table
  - `runtimes/<name>.js`: each exports `{ install(ctx), uninstall(ctx) }`
  - `converters/<name>.js` and `converters/shared.js`: content and frontmatter conversion
  - `install-steps.js`, `uninstall-steps.js`: shared steps
  - `settings.js`, `settings-hooks.js`: settings JSON and hook registration
  - `governance.js`: governance layer, plugins, project scaffold
  - `manifest.js`: file manifest and local-patch preservation
  - `toml.js`, `toml-lexer.js`, `codex-config.js`, `codex-hooks-feature.js`: Codex TOML
  - `copy.js`, `paths.js`, `attribution.js`, `copilot-instructions.js`, `colors.js`, `cli-options.js` (shared mutable flags that `bin/install.js` fills in)

**Hook layer (code):**
- Purpose: Runtime security and observability.
- Location: sources `hooks/gsd-*.js` (check-update, config-protection, context-monitor, cost-tracker, prompt-guard, spawn-tracker, statusline). `scripts/build-hooks.js` writes `hooks/dist/`, which the installer copies.

**Governance and plugin layer:**
- `governance/templates/{global,project,context}/`, `governance/scripts/*.sh`, `governance/tests/*.sh`.
- `plugins/claude-code-factory/`, `plugins/claude-mcp-ecosystem/`: skills, agents, commands. Registered with `--plugins`.

## Data Flow

**Slash command execution:**

1. User runs `/gsd:<cmd>`; the runtime loads `commands/gsd/<cmd>.md`.
2. The command includes its workflow from `get-shit-done/workflows/`.
3. The workflow runs `gsd-tools.cjs init <workflow>` for a JSON context blob.
4. The workflow spawns agents (`gsd-executor` in waves for `execute-phase.md`, then `gsd-verifier`).
5. Agents and workflows update `.planning/` through `gsd-tools.cjs` (`state`, `phase`, `roadmap`, `commit`, `frontmatter`, `verify`).

**gsd-tools dispatch (`get-shit-done/bin/gsd-tools.cjs`):**

1. `main()` handles global flags: `--cwd`, `--ws` (or `GSD_WORKSTREAM`, or the active-workstream file), `--raw`, `--pick <field>`.
2. It resolves the worktree root when `.planning/` is absent, then the project root (`findProjectRoot`) except for commands in `SKIP_ROOT_RESOLUTION`. Git-index commands (`secret-scan`, `harden-repo --hooks`) use `invocationCwd`, the directory before this resolution.
3. `runCommand()` looks up the handler in `COMMANDS` with own-property `lookup()`.
4. Grouped commands route through `subcommands(TABLE, fallback)`.
5. The handler calls `cmdXxx(cwd, ..., raw)`, which prints through `core.output()`. JSON over 50,000 characters goes to a temp file and prints as `@file:<path>`.

**Install flow:**

1. `bin/install.js` parses flags or prompts for runtime and location.
2. `installAllRuntimes()` calls `install(isGlobal, runtime)` per runtime (`bin/lib/install-core.js`).
3. `install()` builds `ctx`, runs `saveLocalPatches` and `cleanupOrphanedFiles`, then calls the runtime module.
4. The runtime module installs commands or skills, then `installPayload(ctx, profile)` in `bin/lib/install-steps.js`: core payload, agents, metadata files, hooks, manifest, governance (Claude only), optional scaffold, leaked-path warning.
5. `finishInstall()` writes settings and the statusline.

**Staged secret scan:**

1. Caller is either the governance `PreToolUse` hook (on a `git commit` Bash command) or the per-repo git `pre-commit` hook.
2. Both run `gsd-tools secret-scan --staged`.
3. `scanStaged()` in `get-shit-done/bin/lib/secret-scan.cjs` matches added lines of the index against `SECRET_PATTERNS`, skipping `.secretscanignore` globs and lockfiles.
4. Clean exits 0; a finding exits 1; a scan that cannot run exits 2. The `PreToolUse` wrapper turns any failure into exit 2 (block).

**Update flow:**

1. Install records `get-shit-done/SOURCE` and `SOURCE_COMMIT` (`bin/lib/install-steps.js`).
2. `hooks/gsd-check-update.js` compares them with the clone's version and HEAD.
3. `get-shit-done/workflows/update.md` pulls the clone fast-forward only and reinstalls from it.

**State Management:**
- Plain files under `.planning/` (`STATE.md`, `ROADMAP.md`, `PROJECT.md`, `config.json`, `CHECKPOINT.json`, `phases/`, `milestones/`, `codebase/`). Workstreams isolate state (`workstream.cjs`). No database.

## Key Abstractions

**COMMANDS dispatch table:**
- Purpose: Map command name to `(args, cwd, raw)` handler.
- Examples: `get-shit-done/bin/gsd-tools.cjs` (`COMMANDS`, `STATE_SUBCOMMANDS`, `INIT_WORKFLOWS`, `WORKSTREAM_SUBCOMMANDS`)
- Pattern: Table-driven routing. Add an entry, never a switch case.

**Runtime module contract:**
- Purpose: Per-runtime install behavior.
- Examples: `bin/lib/runtimes/claude.js`, `bin/lib/runtimes/codex.js`
- Pattern:

```js
const PROFILE = { installsHooks: true };

function install(ctx) {
  installNestedCommands(ctx);
  installPayload(ctx, PROFILE);
  const result = loadRuntimeSettings(ctx);
  registerSettingsHooks(ctx, result.settings, { post: 'PostToolUse', pre: 'PreToolUse' });
  return result;
}
```

**Hook registry:**
- Purpose: Declarative list of settings.json hooks.
- Examples: `GSD_SETTINGS_HOOKS` in `bin/lib/settings-hooks.js`
- Pattern: `{ event, file, marker, matcher, timeout, label }`; registration is skipped when the marker already exists.

**Converter:**
- Purpose: Rewrite Claude-format markdown for a target runtime.
- Examples: `bin/lib/converters/codex.js`, `bin/lib/converters/shared.js`

**Model profiles:**
- `get-shit-done/bin/lib/model-profiles.cjs`; documented in `get-shit-done/references/model-profiles.md`. Model selection is user config (`model_profile`, `model_overrides`).

**Templates:**
- `get-shit-done/templates/` (including `codebase/`, `research-project/`); CLI filling in `get-shit-done/bin/lib/template.cjs`.

## Entry Points

**Installer CLI:**
- Location: `bin/install.js`
- Triggers: `npx get-shit-done-cc`
- Responsibilities: Install or uninstall per runtime.

**Clone setup:**
- Location: `bin/setup-from-clone.js`
- Triggers: `npm run setup`

**GSD tools CLI:**
- Location: `get-shit-done/bin/gsd-tools.cjs`
- Triggers: prompts via `node "$HOME/.claude/get-shit-done/bin/gsd-tools.cjs" ...`

**Slash commands:** `commands/gsd/*.md`

**Installed hooks:** `hooks/dist/gsd-*.js`, registered by `bin/lib/settings-hooks.js` (SessionStart, PreToolUse, PostToolUse) plus the statusline.

**Repo-local hooks:** `.claude/settings.json` registers `Stop` (`.claude/hooks/lesson-capture-gate.cjs`) and `SubagentStop` (`scripts/gsd-agent-health-check.sh`).

## Error Handling

**Strategy:** Fail loud with an explicit message.

**Patterns:**
- CLI: `error(message)` from `core.cjs` exits non-zero.
- Installer: steps push to `ctx.failures`; `installPayload` (`bin/lib/install-steps.js`) exits 1 if any exist after the copy steps, before the manifest and governance layer. Governance gaps are pushed to the same list after that check (see Known Gaps).
- Untrusted JSON: `safeJsonParse` in `get-shit-done/bin/lib/security.cjs`.
- Path safety: `requireSafePath`, `validateShellArg` in `security.cjs`; workstream names are regex-checked in `gsd-tools.cjs`.

## Cross-Cutting Concerns

**Logging:** `console.log` with colors from `bin/lib/colors.js`; `hooks/gsd-cost-tracker.js` records cost metrics.
**Validation:** `security.cjs` loads `lib/injection-patterns.json` at require time; `scripts/build-hooks.js` inlines the same patterns into `hooks/dist/gsd-prompt-guard.js`. CI scans: `scripts/secret-scan.sh`, `scripts/prompt-injection-scan.sh`, `scripts/base64-scan.sh`, `scripts/validate-doc-links.cjs`, `scripts/check-doc-drift.cjs`.
**Authentication:** Not applicable.

## Known Gaps

- `installGovernanceLayer()` in `bin/lib/install-steps.js` pushes missing governance pieces to `ctx.failures`, but nothing reads the list afterward, so a partial governance install does not change the installer's exit code or print the failures summary.
- `package.json` `files` omits `lib/`. `get-shit-done/bin/lib/security.cjs` requires `lib/injection-patterns.json` at load time, and `npm pack --dry-run` lists no such file. A registry install would lack it; clone installs have it.
- `recordExecution()` in `get-shit-done/bin/lib/history.cjs` has no caller in `get-shit-done/`, `agents/`, `commands/`, `hooks/` or `scripts/`; the CLI exposes only `history list|stats|prune`.

---

*Architecture analysis: 2026-12-22*
