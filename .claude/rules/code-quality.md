---
paths:
  - "**/*.{ts,tsx,js,jsx,mjs,sql}"
---
# Code Quality Rules

- **Control flow:** Use a maximum of 3 nesting levels. Use early returns. Use recursion only with a known depth limit, and write the limit in a comment.
- **Bounds:** Give every loop, retry, poll, queue, cache, and input an explicit upper limit or timeout.
- **Function size:** Give each function one job. Keep each function under 60 lines. React components are exempt from the 60-line limit.
- **State and scope:** Declare each variable in the smallest possible scope. Do not use mutable global state. Use immutable data when possible.
- **Errors and checks:** Validate inputs at module boundaries. Handle every error. Do not hide an error. If you ignore an error on purpose, write the reason in a comment. Use explicit runtime checks for production invariants, not `assert`.
- **Simple mechanics:** Do not use macros, reflection, monkey patching, or deep indirection when a direct call works.
- **Warnings:** Fix all compiler, linter, and static-analysis warnings. Do not suppress a warning without an inline reason.
- **Scope:** Apply these rules to new and changed code. Do not refactor existing code only to meet them.
