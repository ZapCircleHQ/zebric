# @zebric/runtime-simulator

## 0.11.1

### Patch Changes

- Updated dependencies [a6b420d]
  - @zebric/runtime-core@0.11.1

## 0.11.0

### Patch Changes

- @zebric/runtime-core@0.11.0

## 0.10.0

### Patch Changes

- 6566582: Resolve policy relations from stored records instead of trusting embedded request objects. Add immutable fields to prevent ownership and parent references from being reassigned after creation across Node, Workers, and simulator writes.

  Ridgeline now authorizes customer accounts and their children through admin-provisioned user-ID memberships instead of email snapshots, including server-side account lookup during creation and adversarial ownership regression coverage.

- Updated dependencies [829c949]
- Updated dependencies [6e3755c]
- Updated dependencies [f1c0589]
- Updated dependencies [6566582]
- Updated dependencies [6566582]
  - @zebric/runtime-core@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [1e8b2eb]
- Updated dependencies [1fe47d5]
- Updated dependencies [1fe47d5]
- Updated dependencies [af85625]
  - @zebric/runtime-core@0.9.0

## 0.8.0

### Patch Changes

- Updated dependencies [c53fff4]
  - @zebric/runtime-core@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [adb3f8e]
- Updated dependencies [2ceb83f]
  - @zebric/runtime-core@0.7.0

## 0.6.3

### Patch Changes

- Updated dependencies [25fabeb]
  - @zebric/runtime-core@0.6.3

## 0.6.2

### Patch Changes

- @zebric/runtime-core@0.6.2

## 0.6.1

### Patch Changes

- @zebric/runtime-core@0.6.1

## 0.5.0

### Minor Changes

- b48d68b: Realign runtime package responsibilities around shared core request, access-control, audit, and query contracts. Remove unused and compatibility-only ports, stop platform runtimes from re-exporting the core API, and make Node, Workers, and simulator query behavior conform to the same normalized access rules.

### Patch Changes

- Updated dependencies [b48d68b]
  - @zebric/runtime-core@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [48bcb96]
- Updated dependencies [9aa29c3]
- Updated dependencies [e0da6cd]
- Updated dependencies [9200a34]
- Updated dependencies [1df1c9a]
- Updated dependencies [4baefc7]
  - @zebric/runtime-core@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [29339d4]
  - @zebric/runtime-core@0.3.1

## 0.3.0

### Minor Changes

- c6cc5a0: Add client-side blueprint widgets, conditional actions and workflow
  preconditions, stronger workflow authorization, and the runtime capabilities
  used by the dog-rescue example.

### Patch Changes

- Updated dependencies [c6cc5a0]
  - @zebric/runtime-core@0.3.0

## 0.0.1

### Patch Changes

- 746e092: Add the browser-only Zebric simulator runtime and React simulator UI polish, including in-memory seeds, simulated auth, client-side rendering, audit events, integration outbox support, and inbound webhook simulation. Runtime core now uses `smol-toml` for blueprint parsing consistency.
- Updated dependencies
- Updated dependencies [746e092]
  - @zebric/runtime-core@0.3.0
