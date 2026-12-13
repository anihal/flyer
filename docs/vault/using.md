# Using this vault

This vault is agent memory for this project. It is not a team wiki or a design system.

Related notes: [[00-index]], [[Flyer]], [[overview]], [[gotchas]], [[decisions]].

## Canonical sources

- [[Flyer]] is the canonical project brief. Other docs link to it. Do not copy it.
- [[plan/index]] is the canonical build plan. Each sprint has one file in `plan/`. Read the index and only the active sprint file.
- `README.md` introduces the project. Keep it short and link to [[Flyer]] for detail.

## Session start

1. Read [[00-index]].
2. Read [[gotchas]].
3. Read the matching playbook in `playbooks/`, if the task deploys or migrates.

## Write notes at milestones only

A milestone is a wave end, a sprint end, a deploy, or a merged feature. Do not log each small task.

1. At a milestone, append an entry to `sessions/YYYY-MM-DD.md`. Use the format in `_templates/session.md`. Keep each entry to 5–10 lines.
2. Add each non-obvious bug fix to [[gotchas]] when you fix it.
3. Add each architecture choice to [[decisions]] when you make it.

## Phase-exit gate

`AGENTS.md` makes the vault update a hard gate at the end of each wave or sprint. Do not start the next wave before the update is committed.

Older topic logs (`sessions/2026-12-11-<topic>.md`) stay as detail. New entries go in the day file.

## Eval cases (deferred)

Do not write eval cases during the hackathon by default.

1. Write one only when the same agent failure occurs a second time and a test cannot catch it.
2. Copy `_templates/eval-case.md` to `evals/cases/NNN-<slug>.md`.

## Edits

1. Agents own the vault. Fix, merge, or delete notes that are wrong or stale.
2. Trust the code over notes. Tell the user about each stale note that you fix.
3. Commit vault notes in the same commit as the code.
4. Before submission, check [[overview]] against the code.

## Secrets

Never put secrets, connection strings, passwords, or personal data in the vault.

## Open in Obsidian

1. Choose File → Open folder as vault.
2. Select `docs/vault/`.
