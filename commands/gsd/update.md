---
name: gsd:update
description: Update GSD from your local clone with changelog display
allowed-tools:
  - Bash
  - AskUserQuestion
---

<objective>
Check for GSD updates, install if available, and display what changed.

Routes to the update workflow which handles:
- Version detection (local vs global installation)
- Clone version checking (clone path recorded at install)
- Changelog reading and display
- User confirmation with clean install warning
- git pull --ff-only, reinstall from the clone, and cache clearing
- Restart reminder
</objective>

<execution_context>
@~/.claude/get-shit-done/workflows/update.md
</execution_context>

<process>
**Follow the update workflow** from `@~/.claude/get-shit-done/workflows/update.md`.

The workflow handles all logic including:
1. Installed version detection (local/global)
2. Clone version checking
3. Version comparison
4. Changelog reading and extraction
5. Clean install warning display
6. User confirmation
7. git pull --ff-only, then reinstall from the clone
8. Cache clearing
</process>
