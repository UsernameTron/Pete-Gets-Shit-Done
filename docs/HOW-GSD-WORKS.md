# How GSD Works: Backend Process Reference

GSD (Get Shit Done) is a plugin for Claude Code that runs a software change through five phases in a fixed order: discuss, plan, execute, verify and ship. A slash command starts each phase. The command loads a workflow file, which is a long Markdown instruction set that the model follows. The workflow spawns specialized agents, each with its own fresh context window, and calls a small Node.js command-line tool to read and update state. Everything a phase produces is written to files under `.planning/` and committed to git, so work can stop and resume in a new session without depending on chat history. A small number of protections are enforced by hooks that block a tool call, and merging is guarded by CI and branch protection where a repository has them. Most phase gates are instructions that the model is told to follow and that a user can override. The process uses more steps and more tokens than an unstructured session. It is intended for work that spans several files or several sessions, and it has two shorter paths for small changes.

## How to read this document

- **Audience.** A technical leader or an agent who has never used GSD.
- **Scope.** What happens behind the commands. This is not a command list. For that, see [COMMANDS.md](COMMANDS.md).
- **Verification date.** Checked against this repository at commit `40f539f` on 2026-12-17. Every count was taken from disk on that date.
- **Sources.** Each behavior claim names the file it comes from, usually in a "Source" line at the end of the subsection. When an older document disagrees with a workflow file or with code, this document follows the workflow file or the code. The differences that matter are listed in [Known differences from other documents](#known-differences-from-other-documents).
- **Paths.** Paths are relative to the repository root. An installed copy lives under `~/.claude/`, which is why workflow files call `$HOME/.claude/get-shit-done/bin/gsd-tools.cjs`.
- **File name placeholders.** `NN` is the zero-padded phase number and `PP` is the plan number inside the phase, as in `03-02-PLAN.md`.

## 1. What it is

### What GSD is and is not

GSD is:

- **A set of files installed into an AI coding tool.** The installer ([bin/install.js](../bin/install.js)) copies commands, workflows, agents and hooks into the tool's configuration directory. Claude Code is the primary target. The installer has modules for eight runtimes in `bin/lib/runtimes/`.
- **A process definition.** Each phase has a command, a workflow, named agents, expected output files and a gate.
- **A file-based state store.** Project goals, requirements, the roadmap, current position and every phase artifact live in `.planning/` as Markdown and JSON.

GSD is not:

- **A standalone application.** It runs only inside an AI coding session ([CLAUDE.md](../CLAUDE.md), Project Overview).
- **A controller that forces the model through steps.** A workflow is text the model reads. Apart from the hooks described in [What enforces the gates](#what-enforces-the-gates), nothing mechanically forces the model to perform each step.
- **A CI system.** This repository has its own GitHub Actions checks. A project that uses GSD has those kinds of checks only if it sets up its own.
- **A merge tool on its main path.** `/gsd:ship` ends at an open pull request and does not merge it ([ship.md](../get-shit-done/workflows/ship.md)).

### The main parts

| Part | Location | Count on disk | What it does |
|------|----------|---------------|--------------|
| Slash commands | `commands/gsd/` | 68 files | Entry points. Each file holds frontmatter (name, arguments, allowed tools) and a pointer to one workflow file. |
| Workflows | `get-shit-done/workflows/` | 76 files | The process logic, written as steps the orchestrating model follows. 14 of them are named chains (`workflow:*`) that combine several commands. |
| Agents | `agents/` | 17 `gsd-*` files | Subagent definitions for research, planning, execution, verification, debugging and auditing. Each one starts with a fresh context window. |
| Command-line tool | `get-shit-done/bin/gsd-tools.cjs` and `get-shit-done/bin/lib/` | 1 router, 23 modules | Deterministic operations: parse plan frontmatter, group plans into waves, update `STATE.md` and `ROADMAP.md`, commit planning files. |
| Execution hooks | `hooks/` | 7 scripts | Scripts Claude Code runs around tool calls. Two can block a call. Five observe or advise. |
| Governance hooks | [settings-hooks.json](../governance/templates/global/settings-hooks.json) | 10 hook definitions | Shell hooks merged into `settings.json` at install. Six block specific git commands, one blocks ending a turn with uncommitted files, three advise. |
| State files | `.planning/` in the project that uses GSD | varies | Project, requirements, roadmap and state files, plus one directory per phase. |
| Templates and references | `get-shit-done/templates/`, `get-shit-done/references/` | 32 top-level template entries, 19 reference files | Document shapes and shared rules that workflows and agents load. |

### How the parts relate

1. The user types a slash command, for example `/gsd:plan-phase 3`.
2. The command file tells the model to load its workflow file and follow it from start to finish.
3. The workflow calls `gsd-tools.cjs init` for that workflow. The tool returns JSON: the phase directory, which model each agent should use, and the relevant config flags.
4. The workflow acts as an orchestrator. It spawns agents with the Task tool and gives each one a list of file paths to read, so the agent loads the material in its own context and the orchestrator stays small.
5. Agents write artifacts into the phase directory and, during execution, commit code.
6. The orchestrator checks what came back, updates `STATE.md` and `ROADMAP.md` through `gsd-tools.cjs`, and prints the next command to run.
7. Hooks run on tool calls throughout, independent of which workflow is active.

Sources: [commands/gsd/plan-phase.md](../commands/gsd/plan-phase.md), [plan-phase.md](../get-shit-done/workflows/plan-phase.md), [execute-phase.md](../get-shit-done/workflows/execute-phase.md). The agent model and directory layout are covered in more depth in [ARCHITECTURE.md](ARCHITECTURE.md).

## 2. Why it is recommended

### Problems it addresses

Each line pairs a problem seen in unstructured AI coding sessions with the mechanism GSD uses against it. Whether each mechanism has evidence behind it is covered in [section 5](#5-expected-benefits).

- **Quality drops as one long session fills its context window.** Each agent gets a fresh context, and the orchestrator passes file paths instead of file contents. [execute-phase.md](../get-shit-done/workflows/execute-phase.md) states a design target of about 10 to 15 percent of the window for the orchestrator.
- **Work is lost when a session ends.** Decisions, plans, progress and results are files in `.planning/`, committed to git.
- **Code gets written before the approach is agreed.** Discuss and plan come first, and a separate agent checks the plan before any code is written.
- **"Done" is claimed without evidence.** A verifier agent checks the codebase against the plan's stated must-haves, then a person confirms behavior in a guided acceptance test.
- **Scope grows mid-task.** The discuss workflow moves new capabilities into a "Deferred Ideas" section ([discuss-phase.md](../get-shit-done/workflows/discuss-phase.md)). The executor fixes bugs and blockers on its own but stops and asks before an architectural change ([execute-plan.md](../get-shit-done/workflows/execute-plan.md), deviation rules).
- **History is hard to review.** The executor makes one commit per task with a fixed message format and writes a summary per plan ([gsd-executor.md](../agents/gsd-executor.md), task commit protocol).
- **An agent edits something it should not.** Blocking hooks reject specific writes and git commands.

### When to use it

Use the full five-phase path when at least one of these is true:

- The change touches several files or needs a design decision.
- The work will take more than one session, or someone else (a person or an agent) may need to pick it up.
- You need a record that links requirements to plans, commits and verification results.
- The work is one phase of a larger roadmap.

### When it is overkill

| Path | Use when | What runs | What it writes |
|------|----------|-----------|----------------|
| No GSD | A question, a read, a throwaway experiment | Nothing | Nothing |
| `/gsd:fast` | At most 3 file edits, about a minute of work, no new dependency, no research. The workflow redirects larger tasks to `/gsd:quick`. | The current session, inline. No plan file and no agents. | One commit. A row in the "Quick Tasks Completed" table of `STATE.md` if that table exists. |
| `/gsd:quick` | A small task with a clear goal | `gsd-planner` in quick mode, then `gsd-executor` in a worktree | `.planning/quick/` gets a directory with a plan and a summary. `STATE.md` is updated. `ROADMAP.md` is not. |
| `/gsd:quick --full` | A small task where you still want checks | Adds a plan check (up to 2 revision rounds) and a `gsd-verifier` pass | Adds a verification file to the quick task directory |
| Full path | Everything in "When to use it" | All five phases | See [section 4](#4-expected-outcomes) |

`/gsd:quick` also accepts `--discuss` (adds a context file), `--research` (adds a research file through `gsd-research-orchestrator`) and `--inline` (behaves like `/gsd:fast`).

Sources: [fast.md](../get-shit-done/workflows/fast.md), [quick.md](../get-shit-done/workflows/quick.md), [commands/gsd/quick.md](../commands/gsd/quick.md).

## 3. How it works

### Lifecycle

```mermaid
flowchart TD
    NP["One-time setup<br/>/gsd:new-project"]
    D["Phase 1, Discuss<br/>/gsd:discuss-phase N"]
    P["Phase 2, Plan<br/>/gsd:plan-phase N"]
    PC{"Plan check passes?"}
    E["Phase 3, Execute<br/>/gsd:execute-phase N<br/>waves of parallel executors"]
    GV{"Goal verification status"}
    GAP["Gap closure plans,<br/>then /gsd:execute-phase N --gaps-only"]
    U["Phase 4, Verify<br/>/gsd:verify-work N"]
    UQ{"Acceptance test issues?"}
    S["Phase 5, Ship<br/>/gsd:ship N<br/>push branch, open pull request"]
    CI{"CI and branch protection"}
    FX["Fix on the branch and push"]
    M["Merged pull request"]

    NP --> D
    D -->|"CONTEXT.md"| P
    P --> PC
    PC -->|"no: revise, up to 3 rounds"| P
    PC -->|"yes: PLAN.md files"| E
    E --> GV
    GV -->|"gaps_found"| GAP
    GAP --> E
    GV -->|"passed or human_needed"| U
    U --> UQ
    UQ -->|"yes: diagnose, plan fixes"| GAP
    UQ -->|"no: UAT.md complete"| S
    S --> CI
    CI -->|"red"| FX
    FX --> CI
    CI -->|"green, a person merges"| M
    M -->|"next phase"| D
```

### Before the first phase

`/gsd:new-project` runs once per project. It interviews the user, writes `.planning/config.json` and `.planning/PROJECT.md`, optionally runs four parallel `gsd-research-orchestrator` agents and a `gsd-research-synthesizer`, writes `.planning/REQUIREMENTS.md` with requirement IDs, and has `gsd-roadmapper` write `.planning/ROADMAP.md` and `.planning/STATE.md`. The roadmap is the list of phases. Discuss and plan both refuse a phase number that is not in the roadmap.

Source: [new-project.md](../get-shit-done/workflows/new-project.md).

### Phase by phase

"Verify" appears twice because it is two separate mechanisms: an automated goal check that runs inside execute, and a user acceptance test that is its own command.

| Phase | Command | Trigger | Reads | Agents | Writes | Gate | On failure |
|-------|---------|---------|-------|--------|--------|------|------------|
| Discuss | `/gsd:discuss-phase N` | The user runs it once phase N is in the roadmap. `/gsd:autonomous` also starts it. | `PROJECT.md`, `REQUIREMENTS.md`, `STATE.md`, context files from earlier phases, codebase maps in `.planning/codebase/` or a targeted search | None by default. Assumptions mode spawns `gsd-assumptions-analyzer`. Advisor mode spawns general-purpose tasks that load the `gsd-advisor-researcher` definition. | `NN-CONTEXT.md` and `NN-DISCUSSION-LOG.md` in the phase directory, committed. A session record in `STATE.md`. | The phase must exist in `ROADMAP.md`. New capabilities are moved to "Deferred Ideas". Nothing downstream requires the context file. | Unknown phase: the workflow exits and points to `/gsd:progress`. |
| Plan | `/gsd:plan-phase N` | The user runs it, or discuss was run with `--auto`. | `STATE.md`, `ROADMAP.md`, `REQUIREMENTS.md`, the context file, the research file, the UI spec if present. With `--gaps`, the verification and acceptance test files. | `gsd-research-orchestrator` (one, optional), `gsd-planner`, `gsd-verifier` in plan scope | `NN-RESEARCH.md`, `NN-VALIDATION.md` when research includes a validation architecture, and one `NN-PP-PLAN.md` per plan | The plan check must return "VERIFICATION PASSED". A requirements coverage check compares requirement IDs in plan frontmatter against the phase's IDs. | The planner revises, up to 3 rounds. After that the user chooses to force proceed, give guidance and retry, or abandon. |
| Execute | `/gsd:execute-phase N` | The user runs it, or plan was run with `--auto`. | The plan index from `gsd-tools.cjs phase-plan-index`. Each executor reads its plan, `PROJECT.md`, `STATE.md`, `config.json`, the project `CLAUDE.md` and project skills. | One `gsd-executor` per plan, each in its own git worktree | Code commits, one per task. One `NN-PP-SUMMARY.md` per plan. | After each wave: the first two created files exist, at least one commit mentions the plan, and the summary has no failed self-check. Then a regression run of earlier phases' test files. | The user is asked whether to retry the plan or continue with the remaining waves. A failed regression run offers fix, continue anyway, or abort. |
| Verify: goal check | None. It is the last part of `/gsd:execute-phase`. | Runs when every plan in the phase has a summary. | Plan must-haves, roadmap success criteria, the codebase | `gsd-verifier` in general scope | `NN-VERIFICATION.md` with status `passed`, `gaps_found` or `human_needed`. On `passed`, `ROADMAP.md`, `STATE.md`, `REQUIREMENTS.md` and `PROJECT.md` are updated. | The phase is marked complete when the status is `passed`, or when it is `human_needed` and the user approves. | `gaps_found`: the workflow offers `/gsd:plan-phase N --gaps`, then `/gsd:execute-phase N --gaps-only`. `human_needed`: it writes `NN-HUMAN-UAT.md` and asks the user. |
| Verify: acceptance test | `/gsd:verify-work N` | The user runs it after execution. | Plan must-haves, summaries, the built code | None when everything passes. On issues: parallel `gsd-debugger` agents, then `gsd-planner`, then `gsd-verifier` in plan scope. | `NN-UAT.md`, committed. Fix plans when issues are found. | A structural check, automated checks of must-haves, then one guided test at a time for items that need a person. | Issues are diagnosed and turned into fix plans. The user then runs `/gsd:execute-phase N --gaps-only`. |
| Ship | `/gsd:ship N` | The user runs it. | The verification file's status, `ROADMAP.md`, the summaries, `STATE.md` | `gsd-validator-hub`, informational only | A pushed branch, a pull request created with `gh pr create`, a "shipped" entry in `STATE.md` | Preflight: verification status is `passed` or `human_needed`, the working tree is clean, the branch is not `main` or `master`, an `origin` remote exists, `gh` is installed and authenticated. | No remote, or `gh` missing or not authenticated: the workflow stops. Uncommitted changes: the user is asked to commit or stash. Missing or failing verification, or running from `main`: a warning and a prompt, not a stop. A validator failure does not block. |

Sources: [discuss-phase.md](../get-shit-done/workflows/discuss-phase.md), [discuss-phase-assumptions.md](../get-shit-done/workflows/discuss-phase-assumptions.md), [plan-phase.md](../get-shit-done/workflows/plan-phase.md), [execute-phase.md](../get-shit-done/workflows/execute-phase.md), [execute-plan.md](../get-shit-done/workflows/execute-plan.md), [verify-work.md](../get-shit-done/workflows/verify-work.md), [diagnose-issues.md](../get-shit-done/workflows/diagnose-issues.md), [ship.md](../get-shit-done/workflows/ship.md).

### Notes on each phase

**Discuss.** The workflow finds the "gray areas" in the phase, which are decisions the roadmap leaves open, and asks the user about the ones they choose to discuss. The context file records locked decisions, areas left to the model's discretion, references the planner must read, and deferred ideas. `workflow.discuss_mode` set to `assumptions` switches to a variant that reads the codebase first and asks the user to correct its assumptions. See [workflow-discuss-mode.md](workflow-discuss-mode.md). With `--prd <file>`, `/gsd:plan-phase` builds the context file from a requirements document and discuss is skipped.

**Plan.** Research is optional and is done by one `gsd-research-orchestrator` agent. The planner splits the phase into plans of two to three tasks. Each plan carries frontmatter (`wave`, `depends_on`, `files_modified`, `autonomous`, `must_haves`) and tasks that list the files to read first and the acceptance criteria. The plan check is the `gsd-verifier` agent in plan scope. It checks eight dimensions: requirement coverage, task completeness, dependency correctness, key links, scope, verification derivation, compliance with the context file, and test coverage mapping. The check is skipped by `--skip-verify` or by setting `workflow.plan_check` to false. A second opinion from other AI tools is available through `/gsd:review`, whose output `/gsd:plan-phase --reviews` feeds back into planning.

Sources: [plan-phase.md](../get-shit-done/workflows/plan-phase.md), [gsd-planner.md](../agents/gsd-planner.md), [gsd-verifier.md](../agents/gsd-verifier.md), [commands/gsd/review.md](../commands/gsd/review.md).

**Execute.** The orchestrator coordinates and does not write code. Each executor follows its plan task by task and commits after each task. It may fix bugs, add missing critical pieces and clear blockers without asking. It must stop and ask before an architectural change. Every deviation is recorded in the plan's summary, which ends with a self-check that confirms the claimed files and commits exist. Plans marked `autonomous: false` contain checkpoints where a person verifies, decides or acts. See [checkpoints.md](../get-shit-done/references/checkpoints.md). In `--auto` mode, verification checkpoints are approved automatically and decision checkpoints take the first option. Checkpoints that need a human action always go to the user.

GSD does not create a branch by default (`git.branching_strategy` is `none`). Create a feature branch before executing, or set the strategy to `phase` or `milestone`. See [CONFIGURATION.md](CONFIGURATION.md#git-branching).

Sources: [execute-phase.md](../get-shit-done/workflows/execute-phase.md), [execute-plan.md](../get-shit-done/workflows/execute-plan.md), [gsd-executor.md](../agents/gsd-executor.md), [core.cjs](../get-shit-done/bin/lib/core.cjs).

**Verify.** The goal check works backward from the phase goal. For each must-have it asks three questions about the code: does the artifact exist, is it substantive and not a stub, and is it wired into the rest of the system. See [verification-patterns.md](../get-shit-done/references/verification-patterns.md). When the status is `passed`, the verifier also scores the work on four weighted dimensions: security 35 percent, performance 25 percent, correctness 25 percent, maintainability 15 percent. Its instructions forbid it from modifying source code. The acceptance test in `/gsd:verify-work` is separate. It first runs a structural check and automated checks of the must-haves, and it only asks the user about items that cannot be checked automatically. The acceptance test file persists, so the test can continue after the context is cleared. `/gsd:validate-phase` can fill test coverage gaps for a phase after the fact.

Sources: [gsd-verifier.md](../agents/gsd-verifier.md), [execute-phase.md](../get-shit-done/workflows/execute-phase.md), [verify-work.md](../get-shit-done/workflows/verify-work.md).

**Ship.** The preflight reads only the verification file written by the goal check. It does not read the acceptance test file, so GSD does not stop a ship when `/gsd:verify-work` was never run. The pull request body is assembled from the roadmap, the summaries, the verification file and the state file. The workflow ends by telling the user to review the pull request and merge when CI passes. Merging is done by a person on GitHub, or by one of the chains in [Running phases as a chain](#running-phases-as-a-chain).

Source: [ship.md](../get-shit-done/workflows/ship.md).

### Wave-based parallel execution

Waves are how GSD runs independent plans at the same time without letting dependent plans run too early.

1. **Assignment happens at plan time.** The planner gives each plan a `wave` number in its frontmatter. A plan with no dependencies is wave 1. Any other plan is one more than the highest wave among the plans it depends on. Two plans may share a wave only if they do not modify the same files ([gsd-planner.md](../agents/gsd-planner.md)).
2. **Grouping is done by code.** `gsd-tools.cjs phase-plan-index` reads the frontmatter and groups plan IDs by wave. A plan with no wave value is treated as wave 1 ([phase.cjs](../get-shit-done/bin/lib/phase.cjs)).
3. **Waves run in order.** Inside a wave, the orchestrator spawns one `gsd-executor` per plan with worktree isolation, in parallel when `parallelization` is on and one after another when it is off. The default is on ([execute-phase.md](../get-shit-done/workflows/execute-phase.md), [core.cjs](../get-shit-done/bin/lib/core.cjs)).
4. **Commit hooks run once per wave.** Parallel executors commit with `--no-verify` to avoid fighting over build locks. The orchestrator then runs `git hook run pre-commit` once after the wave.
5. **Checks sit between waves.** After each wave the orchestrator runs the spot checks listed in the table above. Before wave 2 and later it runs `gsd-tools.cjs verify key-links` to confirm that earlier waves produced what the next wave depends on.
6. **Partial runs are possible.** `--wave N` runs a single wave and stops if a lower wave is incomplete. `--interactive` runs plans one at a time in the main session and asks the user before each plan. Runtimes without a subagent tool fall back to sequential inline execution.

`parallelization.enabled` is the only parallelization setting that is read. The other keys in the config template (`max_concurrent_agents`, `min_plans_for_parallel`, `plan_level`, `task_level`, `skip_checkpoints`) appear in [templates/config.json](../get-shit-done/templates/config.json) and [CONFIGURATION.md](CONFIGURATION.md#parallelization-settings), but no workflow, agent or tool module reads them. The number of executors in a wave equals the number of plans in that wave.

### How state survives between sessions

- **State is files, and the files are committed.** `gsd-tools.cjs commit` commits planning files after each phase step. It skips the commit when `planning.commit_docs` is false ([commands.cjs](../get-shit-done/bin/lib/commands.cjs)).
- **`STATE.md` is the current position.** It is updated when a phase begins, when a session is recorded and when a phase completes. Writes are guarded by a lock file so parallel agents do not overwrite each other ([state.cjs](../get-shit-done/bin/lib/state.cjs)).
- **Rerunning a command resumes it.** `/gsd:execute-phase` skips every plan that already has a summary, so a second run continues from the first incomplete plan. The acceptance test file records each result as it is given ([execute-phase.md](../get-shit-done/workflows/execute-phase.md), [verify-work.md](../get-shit-done/workflows/verify-work.md)).
- **Explicit handoff.** `/gsd:pause-work` writes `.planning/HANDOFF.json` and a `.continue-here.md` file in the phase directory. `/gsd:resume-work` reads `.planning/CHECKPOINT.json` if present, then the handoff file, then any continue-here files ([pause-work.md](../get-shit-done/workflows/pause-work.md), [resume-project.md](../get-shit-done/workflows/resume-project.md)).
- **Clearing context is expected.** Because every phase reads its inputs from files, the workflows recommend clearing the session between phases. `/gsd:progress` and `/gsd:next` read the state files and route to the next step.
- **A warning before context runs out.** The context monitor hook adds a warning to the conversation at 35 percent and at 25 percent of the window remaining ([gsd-context-monitor.js](../hooks/gsd-context-monitor.js), [context-monitor.md](context-monitor.md)).

The full layout of `.planning/` is in [ARCHITECTURE.md](ARCHITECTURE.md) and [USER-GUIDE.md](USER-GUIDE.md).

### What enforces the gates

There are three levels. They differ in whether the model can skip them.

| Level | What is enforced | How | Can it be skipped? |
|-------|------------------|-----|--------------------|
| Hook | Writes into `.planning/` whose content matches a prompt injection pattern or contains invisible Unicode | [gsd-prompt-guard.js](../hooks/gsd-prompt-guard.js) denies the Write or Edit call and exits with code 2 | Not by the model. The hook allows the write if the hook itself errors. |
| Hook | Edits to 32 linter and formatter config file names | [gsd-config-protection.js](../hooks/gsd-config-protection.js) exits with code 2 | Not by the model |
| Hook (governance layer) | `git commit` on `main` or `master`; `git add` of private or generated paths; `git commit` when `CLAUDE.md`, `README.md` or `docs/DEVOPS-HANDOFF.md` is missing; staged content matching secret patterns; `git add` of a nested repository; `git push` with a dirty tree | Six PreToolUse entries in [settings-hooks.json](../governance/templates/global/settings-hooks.json) | Not by the model. The layer is skipped at install with `--no-governance`. |
| Hook (governance layer) | Ending a turn with uncommitted files | A Stop entry in the same file. It lets the stop through when `.planning/.review-pending` exists. See [review-pending-sentinel.md](../get-shit-done/references/review-pending-sentinel.md). | Not by the model, apart from the documented sentinel file |
| CI and branch protection | Tests on three operating system and Node combinations, coverage thresholds of 90 percent overall, 80 percent per file and 95 percent for `security.cjs`, governance tests, link validation, security scans. Six required checks before a merge to `main`. | [test.yml](../.github/workflows/test.yml), [security-scan.yml](../.github/workflows/security-scan.yml), and branch protection as described in [CLAUDE.md](../CLAUDE.md) | Not from a local session. This applies to the GSD repository itself. A project that uses GSD needs its own CI. |
| Instruction | Phase order, the plan check, the requirements coverage check, wave spot checks, the regression run, the goal verification status, the acceptance test, and the ship preflight | Steps in the workflow files that the model is told to perform | Yes. The model can fail to follow them, and the workflows offer overrides: `--skip-verify`, `workflow.plan_check` set to false, "force proceed" after three plan check rounds, and "continue anyway" style options on the coverage check, the regression run and the ship preflight. |

Three points follow from the table:

- **No hook checks phase order.** None of the 7 execution hooks or 10 governance hooks checks that a plan exists before code is written, or that verification passed before a ship. Phase order is an instruction-level gate.
- **Hooks exist only where they are installed.** The installer registers six execution hooks plus the status line in `settings.json` ([settings-hooks.js](../bin/lib/settings-hooks.js)). The governance layer is installed for the Claude runtime only and is on by default ([install-steps.js](../bin/lib/install-steps.js), [governance.js](../bin/lib/governance.js)).
- **The other execution hooks do not block.** The update check, the context monitor, the cost tracker, the spawn tracker and the status line observe or advise.

Customizing the governance layer is covered in [governance-customization.md](governance-customization.md). The hook system is described in [ARCHITECTURE.md](ARCHITECTURE.md#hook-system), with the corrections listed in [Known differences from other documents](#known-differences-from-other-documents).

### Running phases as a chain

- **`--auto`.** `/gsd:discuss-phase N --auto` picks the recommended answers, then starts `/gsd:plan-phase N --auto`, which starts `/gsd:execute-phase N --auto`. Each step starts the next through the Skill tool so the calls do not nest. Setting `workflow.auto_advance` to true makes each phase start the next one without the flag. Without either, each phase stops and prints the next command ([discuss-phase.md](../get-shit-done/workflows/discuss-phase.md), [plan-phase.md](../get-shit-done/workflows/plan-phase.md), [execute-phase.md](../get-shit-done/workflows/execute-phase.md)).
- **`/gsd:autonomous`.** Runs discuss, plan and execute for every remaining phase in the milestone and pauses only for decisions it cannot make ([autonomous.md](../get-shit-done/workflows/autonomous.md)).
- **Named workflows.** `/gsd:do` routes a free-text request to a command or to one of the 14 named workflows ([do.md](../get-shit-done/workflows/do.md)). Three cover this lifecycle. [idea-to-shipped.md](../get-shit-done/workflows/idea-to-shipped.md) runs discuss through ship with two human gates: plan approval and ship approval. [ship-and-merge.md](../get-shit-done/workflows/ship-and-merge.md) takes a verified phase to a merged pull request with two gates: opening the pull request and merging it. [quick-change.md](../get-shit-done/workflows/quick-change.md) runs a small change through `/gsd:quick --full` and the test suite with one gate at the push.

Which chains exist and when to use each is the subject of [CHAIN-PLAYBOOK.md](CHAIN-PLAYBOOK.md).

## 4. Expected outcomes

### After each phase

| After | Files and state you should see |
|-------|--------------------------------|
| `/gsd:new-project` | `.planning/config.json`, `.planning/PROJECT.md`, `.planning/REQUIREMENTS.md`, `.planning/ROADMAP.md`, `.planning/STATE.md` |
| Discuss | `NN-CONTEXT.md` and `NN-DISCUSSION-LOG.md` in the phase directory, both committed |
| Plan | `NN-RESEARCH.md` if research ran, `NN-VALIDATION.md` if research defined a validation architecture, and one or more `NN-PP-PLAN.md` files that passed the plan check or were force-approved |
| Execute | Code commits, one per task, with messages in the form `type(NN-PP): description`. One `NN-PP-SUMMARY.md` per plan. `NN-VERIFICATION.md` with a status. On `passed`: the phase is checked off in `ROADMAP.md`, `STATE.md` points at the next phase, and the requirements traceability table is updated. |
| Verify | `NN-UAT.md` with a result per test and a status of `complete` or `partial`. Fix plans if issues were found. |
| Ship | The branch is pushed. A pull request is open with a body built from the phase artifacts. `STATE.md` records the phase as shipped with the pull request number. |

A finished phase directory looks like this:

```text
.planning/phases/03-user-auth/
  03-CONTEXT.md
  03-DISCUSSION-LOG.md
  03-RESEARCH.md
  03-VALIDATION.md
  03-01-PLAN.md
  03-01-SUMMARY.md
  03-02-PLAN.md
  03-02-SUMMARY.md
  03-VERIFICATION.md
  03-UAT.md
```

### After a full cycle

- An open pull request whose description states what was built and how it was verified.
- A commit history in which each commit belongs to one task of one plan.
- A phase directory that records the decisions, the plans, what each executor did and where it deviated, the automated verification result and the acceptance test result.
- A roadmap, a state file and a requirements file that reflect the completed phase.
- The pull request is not merged. Merge happens after review and CI, by a person or through the `ship-and-merge` workflow.

## 5. Expected benefits

### How the labels are used

- **measured** means a file in this repository contains a number that shows the benefit. The file and its date are cited. Every measured item below is a single observation from this project's own history, not a controlled comparison.
- **expected** means the mechanism exists and is described above, but no file in the repository contains a number that shows the benefit.

No file in this repository compares work done with GSD against the same work done without it. [CONFIDENCE.md](../.planning/CONFIDENCE.md) (generated 2026-10-26) reports 3,072 of 3,072 tests passing and 95.71 percent line coverage. Those numbers describe the health of GSD's own code on that date. They are not evidence that GSD outperforms working without it, and they are not used as such here.

### Benefits and the mechanisms behind them

| Benefit | Mechanism | Label | Evidence |
|---------|-----------|-------|----------|
| Plan problems are found before code is written | The plan check loop in `/gsd:plan-phase`, and optional cross-AI review through `/gsd:review` | measured for the cross-AI review path, one instance. expected for the built-in plan check. | [RETROSPECTIVE.md](../.planning/RETROSPECTIVE.md), v2.8 section, shipped 2026-05-08: a review of one phase produced 4 must-fix and 5 should-fix edits, and the replan landed before any code changed. No file counts issues caught by the built-in plan check. |
| A human acceptance test finds defects that automated verification misses | `/gsd:verify-work` after the automated goal check | measured, one instance | [RETROSPECTIVE.md](../.planning/RETROSPECTIVE.md), v2.5 section, 2026-04-17: 4 of 6 acceptance tests found stale counts that automated verification had missed. [MILESTONES.md](../.planning/MILESTONES.md) records the same 4 fixes for v2.5. |
| Defects are caught before merge | `/gsd:ship` opens a pull request, and CI and branch protection gate the merge | measured, one instance | [RETROSPECTIVE.md](../.planning/RETROSPECTIVE.md), v2.8 section, shipped 2026-05-08: two corrections were caught before merge, and 15 commits that had been made directly on local `main` were detected and moved to a feature branch. |
| The main session stays usable during long work | A fresh context per agent, and an orchestrator that passes paths | expected | The 10 to 15 percent orchestrator figure in [execute-phase.md](../get-shit-done/workflows/execute-phase.md) is a design target, not a measurement. |
| Work resumes after an interruption without re-explaining it | State files, the skip of plans that already have summaries, handoff files | expected | No number in the repository. |
| Shorter elapsed time when plans are independent | Waves of parallel executors | expected | [RETROSPECTIVE.md](../.planning/RETROSPECTIVE.md) records 5 phases with 8 plans in one day for v2.1 (2026-04-10) and about 7 hours for the 2 phases of v3.0 (2026-07-16). There is no baseline without GSD, so these do not show a speedup. |
| A traceable path from requirement to plan to commit to verification | Requirement IDs in plan frontmatter, the coverage check, the commit message format, summaries, verification files | expected | No number shows the benefit. The same file records the opposite problem: requirement checkboxes drifted out of date in three milestones (v2.6 section, 2026-04-18). |
| Specific unsafe actions are blocked whatever the model does | The blocking hooks | expected | The mechanism is deterministic, but no file counts blocked incidents. |

### Costs and tradeoffs

- **More tokens and more elapsed time per change.** With default settings, one phase can spawn a researcher, a planner, a plan checker for up to three rounds, one executor per plan and a verifier, and an acceptance test with issues adds debuggers, a planner and a checker. The repository contains no cost comparison. The cost tracker hook appends usage records to `~/.claude/metrics/costs.jsonl`, which lets a team measure its own cost ([gsd-cost-tracker.js](../hooks/gsd-cost-tracker.js)).
- **Model cost.** The v2.8 retrospective (2026-05-08) records a model mix of about 95 percent Opus for that milestone. Model profiles trade quality for cost. See [CONFIGURATION.md](CONFIGURATION.md#model-profiles).
- **Bookkeeping can drift from reality.** Requirement checkboxes were stale at the end of three milestones (v1.1, v2.1, v2.6). The workflows now call `gsd-tools.cjs requirements mark-complete` and `phase complete`. No later number shows whether the drift is gone.
- **Worktree isolation can lose artifacts.** Summary files written in worktrees were lost when the worktrees were cleaned up (v1.1 section, 2026-03-26), and a verifier report written to a gitignored path was lost the same way (v3.0 section, 2026-07-16).
- **Agents can stall.** One executor stalled twice in v3.0 and needed about two extra resume round trips.
- **Most gates depend on the model following instructions**, and every instruction-level gate has an override. Treat the hooks and CI as the hard limits and the workflow gates as strong defaults.
- **A large surface.** 68 commands and 76 workflows take time to learn, and the documentation has drifted from the code in places. See the next section.
- **Prerequisites.** Git is required. `/gsd:ship` needs a remote and an authenticated `gh` command. Blocking hooks apply only where the runtime supports hooks and the installer registered them.
- **Too heavy for small work.** That is the reason `/gsd:fast` and `/gsd:quick` exist.

Sources for the cost items: [RETROSPECTIVE.md](../.planning/RETROSPECTIVE.md), [execute-plan.md](../get-shit-done/workflows/execute-plan.md), [ship.md](../get-shit-done/workflows/ship.md).

## Known differences from other documents

These are the places where a linked document says something different from the code or workflow files, as of 2026-12-17. This document follows the code and workflow files.

- **Prompt guard.** [ARCHITECTURE.md](ARCHITECTURE.md) describes the prompt guard hook as advisory. [gsd-prompt-guard.js](../hooks/gsd-prompt-guard.js) denies the call and exits with code 2.
- **Counts.** ARCHITECTURE.md gives 44 commands, 46 workflows, 16 agents and 17 tool modules. The directories hold 68, 76, 17 and 23. [docs/README.md](README.md) says 15 agents.
- **A hook that does not exist.** ARCHITECTURE.md documents a `gsd-workflow-guard.js` hook. There is no such file in `hooks/`. The same hook table omits the config protection, cost tracker and spawn tracker hooks.
- **Ship and the acceptance test.** [commands/gsd/ship.md](../commands/gsd/ship.md) and the project README say ship follows a passing `/gsd:verify-work`. [ship.md](../get-shit-done/workflows/ship.md) reads only the verification file and only warns when it is missing or has gaps.
- **Gates that "cannot be skipped".** [CLAUDE.md](../CLAUDE.md) says phase gates cannot be skipped. The workflows provide the overrides listed in [What enforces the gates](#what-enforces-the-gates).
- **Config keys nothing reads.** [CONFIGURATION.md](CONFIGURATION.md) documents `workflow.verifier`, five `parallelization` sub-keys and several `gates` and `safety` keys. `workflow.verifier` is exposed by the init command but no workflow checks it, so the goal check always runs. The five parallelization sub-keys, `gates.confirm_project`, `gates.confirm_phases`, `gates.confirm_roadmap`, `gates.confirm_plan` and `safety.always_confirm_external_services` are not referenced by any workflow, agent, command or tool module.
- **Research agents.** [USER-GUIDE.md](USER-GUIDE.md) shows four parallel researchers during plan. [plan-phase.md](../get-shit-done/workflows/plan-phase.md) spawns one `gsd-research-orchestrator`. Four parallel researchers run in `/gsd:new-project`.
- **An unused workflow file.** [verify-phase.md](../get-shit-done/workflows/verify-phase.md) is marked in its first line as not referenced by any command or runtime workflow. The goal check is the `gsd-verifier` agent, spawned directly by `execute-phase.md`.
- **Execution history.** USER-GUIDE.md says execution outcomes are tracked in `.planning/history/executions.jsonl`. The `recordExecution` function in [history.cjs](../get-shit-done/bin/lib/history.cjs) has no caller in the tool modules, and no workflow, agent or command file calls a command that records history.

## Related documents

- [ARCHITECTURE.md](ARCHITECTURE.md): system layers, agent model, `.planning/` layout.
- [USER-GUIDE.md](USER-GUIDE.md): walkthroughs, troubleshooting and the [recovery quick reference](USER-GUIDE.md#recovery-quick-reference).
- [CONFIGURATION.md](CONFIGURATION.md): the config schema, [workflow toggles](CONFIGURATION.md#workflow-toggles), model profiles and branching.
- [CHAIN-PLAYBOOK.md](CHAIN-PLAYBOOK.md): which commands and workflows chain themselves.
- [COMMANDS.md](COMMANDS.md): every command with its flags.
- [AGENTS.md](AGENTS.md): agent roles and tools.
- [CLI-TOOLS.md](CLI-TOOLS.md): the `gsd-tools.cjs` interface.
