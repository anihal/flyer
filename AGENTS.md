# Instructions for coding agents

Flyer is a live map of NYC events happening right now. It is a hackathon build: submit by 8:00am ET Sun Dec 13, 2026.

- Brief: [docs/vault/Flyer.md](docs/vault/Flyer.md). Plan: [docs/vault/plan/index.md](docs/vault/plan/index.md), with one file for each sprint.
- Put repo-wide rules here. Put file-type rules in `.claude/rules/`. Claude Code loads `.claude/rules/` automatically.

## Commands

| Task | Command |
|---|---|
| Dev (app only) | `npm run dev` → http://localhost:5173 |
| Dev (app + functions) | `npx netlify-cli dev` → http://localhost:8888 |
| Lint (oxlint) | `npm run lint` |
| Typecheck (`tsc -b`) | `npm run typecheck` |
| Build (`tsc -b && vite build`) | `npm run build` |
| Unit tests (Node test runner) | `npm test`, or `node --test <path>` for one file |

## Ask first

Get explicit approval from the user before you do these things:

- Delete files, or untrack files from git.
- Write or run a schema migration, or run the seed script against Supabase.
- Add a dependency, or touch `.env` files or secrets.
- Force push, rewrite git history, or run an irreversible command.
- Edit, skip, or weaken a test to make it pass. Do not hardcode expected outputs.

## Coding rules

1. State your assumptions. If the request is unclear, list the options and ask.
2. Write the minimum clear code. Do not add speculative abstractions or config.
3. Change only the lines the task needs. Match the existing style. Do not refactor nearby code.
4. Remove dead code that your change made. Report older dead code, but do not delete it.
5. If the same error occurs 3 times, stop and report what you tried.

## Verification (inner loop)

Run these before you say a task is done. Write `not verified` for each check that you did not run.

1. `npm run lint`: expect 0 warnings and 0 errors.
2. `npm run typecheck`: expect exit 0 and no output.
3. `npm run build`: expect `✓ built`. Ignore the chunk-size warning.
4. `npm test`: run it when a change touches code that has tests.
5. UI/runtime check: do this for each non-trivial frontend, MapLibre, or Supabase change.
   1. Start `npm run dev` in the background.
   2. With Playwright MCP, open http://localhost:5173 at 390x844.
   3. Take a screenshot. Confirm the map and the changed UI render.
   4. Run `browser_console_messages` at level `error`. Expect 0 errors.
   5. Save screenshots in `.playwright-mcp/`, which git ignores. Stop the dev server after the check.

Use the `reviewer` subagent ([.claude/agents/reviewer.md](.claude/agents/reviewer.md)) for each non-trivial diff before you commit.

End each non-trivial task with: what changed, commands and results, what is not verified, and risks.

## Memory vault

`docs/vault/` is agent memory, kept as an Obsidian vault. [docs/vault/using.md](docs/vault/using.md) has the full rules.

- At session start, read `docs/vault/00-index.md` and `docs/vault/gotchas.md`.
- Write a session log only at a milestone: a wave end, a sprint end, a deploy, or a feature merge.
- When working on a sprint, read `docs/vault/plan/index.md` and ONLY the active sprint file (`docs/vault/plan/sX.md`). Never load all sprint files into context at once. When spawning a subagent, pass only the relevant Contract section and its single task block.
- Add each non-obvious bug fix to `gotchas.md`. Add each architecture choice to `decisions.md`.
- Write an eval case only when the same agent failure occurs a second time.

### Phase-exit gate

The lead session MUST update `docs/vault/` at the end of each wave or sprint. Do not start the next wave before this update.

1. Append an entry to `docs/vault/sessions/YYYY-MM-DD.md`. Create the file if it does not exist.
2. In the entry, write the wave or sprint, the tasks shipped, the key files, the verification results, and the next wave.
3. Update `docs/vault/decisions.md` if a contract, API, or architecture decision changed.
4. Update `docs/vault/overview.md` if you added entry points, env vars, or live endpoints.
5. Commit the vault changes at the end of the wave, or in the last task commit of the wave.
6. Tick the `Phase-exit vault update` checkbox in the sprint file. Update the **Status** column in `docs/vault/plan/index.md`.

## Subagents

- Use subagents for broad searches, parallel independent tasks, planning, and diff review.
- Do not use subagents for small tasks, dependent steps, or parallel edits to one file.
- Give each subagent the goal, done criteria, allowed files, and check commands.
- Treat subagent output as a claim. Verify key findings before you act on them.
