---
name: gsd:harden-repo
description: |
  Audit and enforce GitHub branch protection rules for the current repo's default branch.
  Compares current settings against GSD's standard policy and reports gaps. Use --fix to
  apply the policy, --dry-run to preview the payload, --hooks to install the secret-scan
  git pre-commit hook in this repo. Use when setting up a new repo, after changing branch
  protection in the UI, or as a periodic governance check.
argument-hint: "[--fix] [--dry-run] [--hooks] [--branch <name>]"
allowed-tools:
  - Read
  - Bash
  - AskUserQuestion
---

# /gsd:harden-repo

Audit GitHub branch protection settings against GSD's standard policy. Optionally enforce the policy with `--fix`.

The policy is a floor. `--fix` only tightens: settings already stricter than the policy (more required approvals, code owner reviews, admin enforcement, push restrictions) are kept, and settings the policy does not name (conversation resolution, last-push approval, dismissal restrictions, bypass allowances, branch lock, per-check app IDs) are carried over unchanged. Stricter settings audit as PASS.

## When to Use

- Setting up a new repo — ensure branch protection is configured correctly from the start
- After changing protection in the GitHub UI — verify the changes match the standard
- Periodic governance audit — confirm protection has not drifted
- After a security incident — verify enforcement is real, not cosmetic

## Usage

```
/gsd:harden-repo                    # Audit current repo's default branch
/gsd:harden-repo --fix              # Audit and fix with confirmation prompt
/gsd:harden-repo --fix --dry-run    # Show the PUT payload without sending
/gsd:harden-repo --branch main      # Target a specific branch
/gsd:harden-repo --hooks            # Install the secret-scan pre-commit hook only (no GitHub needed)
```

`--fix` also installs the secret-scan pre-commit hook. The hook scans the staged index on
every commit in this repo, including `git commit -a` and commits made outside Claude Code.
List false positives in `.secretscanignore`.

## What It Checks

- `required_pull_request_reviews` exists (blocks direct pushes)
- `required_approving_review_count` is at least 0 (forces PR path, no human gate)
- `dismiss_stale_reviews` is false or stricter
- `require_code_owner_reviews` is false or stricter
- `required_status_checks` exists with `strict: true`
- Existing status check contexts are preserved (never invented)
- `enforce_admins` is false or stricter
- `allow_force_pushes` is false
- `allow_deletions` is false
- `required_linear_history` is false or stricter
- `restrictions` is null or stricter (existing push restrictions are kept)

## Instructions

Route to: @~/.claude/get-shit-done/workflows/harden-repo.md

Parse `$ARGUMENTS` for:
- `--fix` flag: tighten protection up to the standard policy (requires confirmation)
- `--dry-run` flag: show what --fix would do without applying
- `--branch <name>`: target branch (default: main)
- `--hooks` flag: install the secret-scan git pre-commit hook and stop
