# Project Index

Agent memory for coding agents. Read [[using]] first. This is not a team wiki.

- [[Flyer]] — Project brief: problem, features, tracks, deadline
- [[using]] — When to read and write notes
- [[overview]] — Architecture, key entry points, data flow
- [[gotchas]] — Known traps and non-obvious fixes
- [[decisions]] — Architecture decision log

## Active Playbooks
- [[playbooks/deploy]]
- [[playbooks/migrations]]

## Folders
- `sessions/` — One log per non-trivial task: `YYYY-MM-DD-<topic>.md`
- `evals/cases/` — Repeatable agent failures to test again: `NNN-<slug>.md`
- `_templates/` — Copy a template to start a new note

## Rules
- Notes are context, not truth. If a note conflicts with the code, trust the code and fix the note.
- Agents own the vault. Fix or delete notes that are wrong or stale.
- Do not copy `docs/*.md` into this vault. Link to those files.
