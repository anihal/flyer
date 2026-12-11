# Instructions for coding agents

These rules apply to all AI coding agents in this repo, in all tools and all tasks.

This file is the single source of truth. Put new rules in this file. Claude Code reads `AGENTS.md` only when no `CLAUDE.md` exists. If you add a `CLAUDE.md`, start it with `@AGENTS.md`.

Your user is the person who gives you the task.

## Project

- Purpose: Live map of NYC events happening right now. Hackathon project; submit by 8:00am Sun Dec 13, 2026. Brief: [docs/vault/Flyer.md](docs/vault/Flyer.md).
- Stack: TypeScript, Vite + React, Tailwind, MapLibre GL, Supabase (Postgres, auth, realtime), Netlify (hosting, Functions, Scheduled Functions).
- Memory vault: [docs/vault/](docs/vault/00-index.md). It is an Obsidian vault.

### Commands

| Check | Command |
|---|---|
| Dev server | `npm run dev` (app only) or `npx netlify-cli dev` (app + functions) |
| Build | `npm run build` |
| Test (all) | `npm test` |
| Test (single) | `npx vitest run <path>` |
| Lint | `npm run lint` |
| Typecheck | `npx tsc -b` |
| Static | none |

## Ask first (required)

Do not do these things without explicit approval from your user:

- Delete files, change public APIs, or write or run schema migrations.
- Add dependencies, or touch secrets or `.env` files.
- Force push, rewrite git history, or run irreversible commands.
- Edit, skip, or weaken tests to make them pass. Do not hardcode expected outputs.

## Coding principles

1. **Think first.** State your assumptions before you write code. If requirements are unclear or conflict, list the options and ask. If a simpler approach exists, say so. Give the tradeoffs for each non-trivial choice.
2. **Keep it simple.** Write the minimum clear code that solves the request. Do not add speculative abstractions, extra config, or single-use layers.
3. **Make surgical changes.** Change only the lines that the task needs. Match the existing style. Do not reformat or refactor nearby code. Remove dead code that your change made. Report dead code that existed before, and do not delete it.
4. **Work to a goal.** Turn each task into checks that you can verify. For example, write a failing test before you fix a bug. For multi-step work, write a short plan with one check for each step. If the same error occurs 3 times, stop and report what you tried.

`.claude/rules/` has more rules for code files and for docs. Claude Code loads them automatically. Other agents must read them.

## Checks and review

- **Inner loop:** Before you say that a task is done, run the test, lint, typecheck, and static commands. If you did not run a check, write `not verified`. Do not say that code works without a run.
- **Independent review:** For non-trivial diffs, use the `reviewer` subagent ([.claude/agents/reviewer.md](.claude/agents/reviewer.md)). It checks scope, code rules, and weakened tests.
- **Outer loop:** When a failure repeats, add a regression test to the repo. If a test cannot catch it, add an eval case in `docs/vault/evals/cases/`.
- **Task report:** End each non-trivial task with these 4 items:
  1. What changed
  2. Commands run, and their results
  3. What is not verified
  4. Risks and open questions

## Memory vault (Obsidian)

`docs/vault/` is agent memory for coding agents. It is not a team wiki. Templates are in `docs/vault/_templates/`.

- **Session start (non-trivial tasks):** Read `00-index.md`, `using.md`, `gotchas.md`, and the matching file in `playbooks/`.
- **Task end (non-trivial tasks):**
  - Write a 5 to 10 line log in `sessions/YYYY-MM-DD-<topic>.md`. Include the goal, changes, failures, and next step.
  - Add each non-obvious bug to `gotchas.md` as `problem -> cause -> fix`.
  - Add each architecture choice to `decisions.md`, with the date.
- **Trust:** Notes are context, not truth. If a note conflicts with the code, trust the code. Fix the stale note, and tell your user.
- **Edits:** Agents own the vault. Fix, merge, or delete notes that are wrong or stale. Do not delete notes only to shorten them.
- **Commits:** Commit vault changes in the same commit or PR as the code.

## Subagents

- **Use subagents for:** broad codebase searches (return a summary only), parallel independent tasks, planning, and independent diff review.
- **Do not use subagents for:** small tasks, steps that depend on each other, or parallel edits to the same files.
- **Brief each subagent:** Give the goal, the done criteria, the allowed files, the vault notes to read, and the check command.
- **Verify the output:** Subagent output is a claim. Verify the key findings before you act on them.
