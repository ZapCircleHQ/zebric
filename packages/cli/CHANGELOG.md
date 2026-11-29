# @zebric/cli

## 0.11.1

### Patch Changes

- Updated dependencies [a6b420d]
  - @zebric/runtime-core@0.11.1
  - @zebric/runtime-node@0.11.1
  - create-zebric@0.11.1

## 0.11.0

### Minor Changes

- a1d9970: Add non-interactive `zebric init` with the tested first-app starter, package scripts,
  and overwrite protection. Make dev, validate, and audit discover the only default
  TOML or JSON Blueprint and require an explicit path when both exist. Add strict
  port validation, `--admin-port`, Blueprint preflight validation, and actionable
  startup diagnostics for missing files, occupied ports, and database write failures.

### Patch Changes

- 7dd09ac: Correct the CLI README's package invocation for use without a global installation.
- 3c86531: Add `create-zebric`, so `npm create zebric@latest my-app` creates the first-app starter.
  `npx @zebric/cli` cannot select between the package's two commands; use
  `npx --package @zebric/cli zebric <command>` instead. `zebric init` now shares its
  starter with `create-zebric`, and published packages no longer include test files.
- Updated dependencies [3c86531]
  - create-zebric@0.11.0
  - @zebric/runtime-core@0.11.0
  - @zebric/runtime-node@0.11.0

## 0.10.0

### Minor Changes

- f1c0589: Add a deterministic blueprint audit API and CLI with stable JSON findings, severity thresholds, and snapshot checking. Check all example blueprint audit snapshots in CI.

### Patch Changes

- Updated dependencies [829c949]
- Updated dependencies [6e3755c]
- Updated dependencies [f1c0589]
- Updated dependencies [6566582]
- Updated dependencies [6566582]
  - @zebric/runtime-core@0.10.0
  - @zebric/runtime-node@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [1e8b2eb]
- Updated dependencies [1fe47d5]
- Updated dependencies [1fe47d5]
- Updated dependencies [af85625]
  - @zebric/runtime-core@0.9.0
  - @zebric/runtime-node@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [c53fff4]
  - @zebric/runtime-core@0.8.0
  - @zebric/runtime-node@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [d946f63]
- Updated dependencies [adb3f8e]
- Updated dependencies [2ceb83f]
  - @zebric/runtime-node@0.7.0
  - @zebric/runtime-core@0.7.0

## 0.6.3

### Patch Changes

- 25fabeb: Make `zebric dev --seed` work: entities can declare a `seed` array of sample records that is inserted when the entity is empty. The quickstart blueprint now ships sample posts.
- Updated dependencies [25fabeb]
  - @zebric/runtime-core@0.6.3
  - @zebric/runtime-node@0.6.3

## 0.6.2

### Patch Changes

- Updated dependencies [c9b9e20]
  - @zebric/runtime-node@0.6.2
  - @zebric/runtime-core@0.6.2

## 0.6.1

### Patch Changes

- Updated dependencies [2269b4c]
  - @zebric/runtime-node@0.6.1
  - @zebric/runtime-core@0.6.1

## 0.5.0

### Patch Changes

- Updated dependencies [b48d68b]
  - @zebric/runtime-core@0.5.0
  - @zebric/runtime-node@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [48bcb96]
- Updated dependencies [e0da6cd]
- Updated dependencies [9200a34]
  - @zebric/runtime-node@0.4.0

## 0.3.1

### Patch Changes

- @zebric/runtime-node@0.3.1

## 0.3.0

### Minor Changes

- c6cc5a0: Add client-side blueprint widgets, conditional actions and workflow
  preconditions, stronger workflow authorization, and the runtime capabilities
  used by the dog-rescue example.

### Patch Changes

- Updated dependencies [c6cc5a0]
  - @zebric/runtime-node@0.3.0

## 0.3.0

### Minor Changes

- Release Zebric 0.3.0 to capture the broader platform work across client-side widgets, benchmarking, diagnostics, playground improvements, and dependency/runtime updates.

### Patch Changes

- Updated dependencies
  - @zebric/runtime-node@0.3.0

## 0.2.3

### Patch Changes

- cfd46f3: Fix the Zebric engine version reported by the Node runtime so it follows the package version instead of a stale hard-coded value.
- Updated dependencies [cfd46f3]
  - @zebric/runtime-node@0.2.3

## 0.2.0

### Patch Changes

- Updated dependencies
  - @zebric/runtime@0.2.0
