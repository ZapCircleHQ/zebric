---
"create-zebric": minor
"@zebric/cli": patch
---

Add `create-zebric`, so `npm create zebric@latest my-app` creates the first-app starter.
`npx @zebric/cli` cannot select between the package's two commands; use
`npx --package @zebric/cli zebric <command>` instead. `zebric init` now shares its
starter with `create-zebric`, and published packages no longer include test files.
