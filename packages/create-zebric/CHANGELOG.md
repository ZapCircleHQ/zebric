# create-zebric

## 0.11.1

No changes in this release.

## 0.11.0

### Minor Changes

- 3c86531: Add `create-zebric`, so `npm create zebric@latest my-app` creates the first-app starter.
  `npx @zebric/cli` cannot select between the package's two commands; use
  `npx --package @zebric/cli zebric <command>` instead. `zebric init` now shares its
  starter with `create-zebric`, and published packages no longer include test files.
