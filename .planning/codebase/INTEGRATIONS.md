# External Integrations

**Analysis Date:** 2026-12-22

## APIs & External Services

**GitHub (via `gh` CLI):**
- `harden-repo --hooks` is local only and needs no `gh` (see Git Hooks below)
- `get-shit-done/bin/lib/harden-repo.cjs` audits and writes branch protection (`gh api repos/{owner}/{repo}/branches/{branch}/protection`, GET and PUT)
  - Client: `execFileSync('gh', args)`, no shell
  - Auth: the operator's `gh auth login`; preflight fails if unauthenticated
  - Existing status check contexts are preserved on PUT

**Local GSD clone (update source; no package registry):**
- The installer writes the clone path to `get-shit-done/SOURCE` and its commit to `get-shit-done/SOURCE_COMMIT` (`bin/lib/install-steps.js`)
- `hooks/gsd-check-update.js` reads the clone's `package.json` and compares `SOURCE_COMMIT` with the clone HEAD in a detached child at `SessionStart`; `GSD_UPDATE_SOURCE` overrides the `package.json` path
  - Only an absolute local `SOURCE` path is trusted (no relative paths or network shares)
  - Writes the result to `cache/gsd-update-check.json` under the detected runtime config dir
- `/gsd:update` (`get-shit-done/workflows/update.md`) fetches, previews, confirms, runs `git pull --ff-only`, then runs the clone's `bin/install.js`

**Brave Search (optional):**
- `websearch` subcommand of `get-shit-done/bin/gsd-tools.cjs`, implemented in `get-shit-done/bin/lib/commands.cjs` (`cmdWebsearch`), calls `https://api.search.brave.com/res/v1/web/search`
  - Auth: `X-Subscription-Token` from `BRAVE_API_KEY` only
  - Unset key returns `{ available: false }` so agents use the host WebSearch tool
  - Mismatch: `config.cjs` and `init.cjs` also report Brave as available when `~/.gsd/brave_api_key` exists, but `cmdWebsearch` never reads that file

**MCP servers (host-configured, not bundled):**
- Agent `tools:` frontmatter grants `mcp__context7__*`, `mcp__firecrawl__*`, `mcp__exa__*` (for example `agents/gsd-ui-researcher.md`)
- `get-shit-done/bin/lib/config.cjs` and `init.cjs` detect `FIRECRAWL_API_KEY` / `EXA_API_KEY` (or `~/.gsd/*_api_key`) and set availability flags. No HTTP client code for either.
- `plugins/claude-mcp-ecosystem/workspace-ops/hooks/hooks.json` runs an MCP health check at `SessionStart`

## Data Storage

**Databases:**
- None. All state is file based.

**File Storage:**
- Local filesystem only
- `.planning/` - GSD state and codebase maps (`phases/` and `config.json` are gitignored)
- `.claude/agent-memory/`, `state/`, `context/` - gitignored
- `~/.claude/metrics/costs.jsonl` - `hooks/gsd-cost-tracker.js`
- `~/.claude/metrics/spawns.jsonl` - `hooks/gsd-spawn-tracker.js`

**Caching:**
- Update check cache only (`hooks/gsd-check-update.js`)

## Authentication & Identity

**Auth Provider:**
- None. The host AI runtime owns authentication. External access uses the operator's `gh` session and optional API keys.

## Monitoring & Observability

**Error Tracking:**
- None

**Logs:**
- Hook stdout/stderr; `GSD_DEBUG` enables diagnostics in `get-shit-done/bin/lib/core.cjs`
- JSONL cost and spawn ledgers (above), advisory only
- `hooks/gsd-statusline.js` and `hooks/gsd-context-monitor.js` report context usage

## CI/CD & Deployment

**Hosting:**
- npm package `get-shit-done-cc`; GitHub repo `UsernameTron/Pete-Gets-Shit-Done`

**CI Pipeline (GitHub Actions, `.github/workflows/`):**

| Workflow | Jobs | Trigger | Purpose |
|----------|------|---------|---------|
| `test.yml` | `test` (3-way matrix), `governance`, `docs-integrity` | push/PR to main, manual | Tests with coverage, governance shell tests, doc links |
| `security-scan.yml` | `security` | PR to main | Prompt injection, base64 and secret scans; rejects committed `coverage/` |
| `auto-label-issues.yml` | `add-triage-label` | issue opened | Adds `needs-triage` |

- Full-suite legs run `npm run coverage:check`. Ubuntu/Node 22 also runs `scripts/check-doc-drift.cjs`. Full Node 22 legs upload lcov.
- `actions/checkout` and `actions/setup-node` are SHA pinned. `actions/setup-python@v5`, `actions/upload-artifact@v4` and `actions/github-script@v8` use tags.
- Per `CLAUDE.md`, branch protection on `main` requires 6 checks, and CodeQL and secret scanning run on the GitHub side (no CodeQL workflow file in the repo; remote settings not verified).

**Dependabot:**
- `.github/dependabot.yml`: weekly npm updates.

**Other GitHub config:** `.github/CODEOWNERS`, `.github/FUNDING.yml`, `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`

## Environment Configuration

**Required env vars:**
- None for core functionality
- `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` is expected in `~/.claude/settings.json` by `governance/scripts/health-check.sh`

**Optional env vars:**
- `BRAVE_API_KEY`, `FIRECRAWL_API_KEY`, `EXA_API_KEY`, `GSD_UPDATE_SOURCE` (full list in `STACK.md`)

**Secrets location:**
- Operator shell environment or `~/.gsd/*_api_key` files; none in the repo
- `.env`, `.env.*`, `*.pem`, `*.key` are gitignored; CI runs `scripts/secret-scan.sh`

## Webhooks & Callbacks

**Incoming:**
- None

**Outgoing:**
- None

## Claude Code Hooks and Plugins

**Distributed hooks (`hooks/`, registered by `bin/lib/settings-hooks.js`):**

| File | Event / matcher | Purpose |
|------|-----------------|---------|
| `gsd-check-update.js` | `SessionStart` | Update check |
| `gsd-context-monitor.js` | `PostToolUse`, `Bash\|Edit\|Write\|MultiEdit\|Agent\|Task` | Context window warnings |
| `gsd-cost-tracker.js` | `PostToolUse` | Cost ledger |
| `gsd-prompt-guard.js` | `PreToolUse`, `Write\|Edit` | Injection patterns from `lib/injection-patterns.json` (23) |
| `gsd-config-protection.js` | `PreToolUse`, `Write\|Edit` | Protects 32 config filenames |
| `gsd-spawn-tracker.js` | `PreToolUse`, `Task\|Agent` | Spawn ledger |
| `gsd-statusline.js` | `statusLine` setting | Status bar |

Event names above are for Claude Code. `bin/lib/runtimes/gemini.js` and `antigravity.js` register the same hooks under `BeforeTool` / `AfterTool`.

A new hook must be added to both `HOOKS_TO_COPY` in `scripts/build-hooks.js` and `GSD_SETTINGS_HOOKS` in `bin/lib/settings-hooks.js`.

**Governance hooks (`governance/templates/global/settings-hooks.json`, merged by `bin/lib/governance.js`):**
- Inline shell commands for Claude installs. The `PreToolUse` `Bash` secret scan runs `gsd-tools secret-scan --staged` from the global install, then a project-local one; it blocks if neither exists and does nothing outside a git repository.

**Git Hooks:**
- `gsd-tools harden-repo --hooks` (also run by `/gsd:harden-repo --fix`) writes `.git/hooks/pre-commit`, which runs `secret-scan --staged` (`get-shit-done/bin/lib/secret-scan.cjs`). It never overwrites a foreign hook or writes into a custom `core.hooksPath`.
- Both secret scans honor `.secretscanignore`.

**Project-local hooks (`.claude/settings.json`, not distributed):**
- `Stop` runs `.claude/hooks/lesson-capture-gate.cjs`
- `SubagentStop` runs `scripts/gsd-agent-health-check.sh`

**Bundled plugins:**

| Plugin | Version | Skill directories |
|--------|---------|-------------------|
| `plugins/claude-code-factory/` | 1.0.0 | 26 |
| `plugins/claude-mcp-ecosystem/` | 2.0.0 | 7 |

Local marketplace manifest: `plugins/claude-mcp-ecosystem/.claude-plugin/marketplace.json`

---

*Integration audit: 2026-12-22*
