# Using this vault

This vault is agent memory for this project.
It is not a team wiki, a roadmap, or a design system.
Canonical docs stay in `docs/*.md`.
Agents read and write short notes here.

Related notes: [[00-index]], [[overview]], [[gotchas]], [[decisions]].

## Session start

1. Read [[00-index]].
2. Read [[using]].
3. Read [[gotchas]].
4. Read the matching playbook in `playbooks/`.

## Task end

1. Write `sessions/YYYY-MM-DD-<topic>.md` from `_templates/session.md`.
2. Keep the log to 5–10 lines.
3. Record the goal, the changes, the failures, and the next step.
4. Add new traps to [[gotchas]].
5. Add new architecture choices to [[decisions]].

## Edits

1. Agents own the vault.
2. Fix, merge, or delete notes that are wrong or stale.
3. Trust the code over notes. Tell your user about each stale note that you fix.

## Weekly

1. Check [[overview]] against the code and the README.
2. Fix stale notes.

## Secrets and canonical docs

Never put secrets, connection strings, passwords, or personal data in the vault.

Do not copy files from `docs/` into the vault. Link to them instead.

Roadmap and owners live in the issue tracker, not in this vault.

## Eval cases

If the same agent failure repeats and a test cannot catch it, add an eval case.

1. Copy `_templates/eval-case.md`.
2. Write `evals/cases/NNN-slug.md`.

## Commits

Commit vault notes in the same commit or PR as the code (`AGENTS.md`).

## Open in Obsidian

1. Choose File → Open folder as vault.
2. Select `docs/vault/`.
