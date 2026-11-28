# @zebric/runtime-node

## 0.11.1

### Patch Changes

- a6b420d: Enforce page authentication on widget events and lookup searches, bind widget
  mutations to configured entities and dynamic fields, and reject unavailable rows
  (logging storage failures server-side). Remove internal error details from widget
  responses and from 5xx responses on Node's auth, webhook, action and entity API
  routes; 4xx entity API errors keep `details`, matching Workers.

  Client IPs are now resolved once per request from a trusted source and shared by
  rate limiting, tracing and audit records. Node uses the socket peer and trusts
  `X-Forwarded-For` only from peers listed in `dev.rateLimit.trustedProxyIps`,
  walking the chain right to left, stopping at the first non-IP entry, and accepting
  entries with ports or bracketed IPv6. Workers uses `CF-Connecting-IP`. Audit
  records no longer take their IP from client-supplied `X-Forwarded-For` or
  `X-Real-IP` headers; `extractIp` returns the new `HttpRequest.clientIp`, which
  runtimes set via `injectClientIpIntoRequest`.

  Update dependencies to patched releases for known security advisories.

- Updated dependencies [a6b420d]
  - @zebric/runtime-core@0.11.1
  - @zebric/runtime-hono@0.11.1
  - @zebric/observability@0.11.1
  - @zebric/notifications@0.11.1

## 0.11.0

### Patch Changes

- @zebric/notifications@0.11.0
  - @zebric/observability@0.11.0
  - @zebric/runtime-core@0.11.0
  - @zebric/runtime-hono@0.11.0

## 0.10.0

### Minor Changes

- 6e3755c: Add declarative MCP Apps table and detail views, blueprint validation and composition, and a transport-independent MCP server configuration hook. Views use sandboxed HTML resources and host-mediated read-only refresh while preserving existing tool authorization and text responses.

### Patch Changes

- 6566582: Support blueprint-owned filters on collection relations during policy hydration and normalize omitted nullable fields when authorizing creates. This lets active stored memberships govern example access without copied email or ownership snapshots.

  Map protected mutation and validation domain errors to client HTTP statuses on generic entity routes.

- 6566582: Resolve policy relations from stored records instead of trusting embedded request objects. Add immutable fields to prevent ownership and parent references from being reassigned after creation across Node, Workers, and simulator writes.

  Ridgeline now authorizes customer accounts and their children through admin-provisioned user-ID memberships instead of email snapshots, including server-side account lookup during creation and adversarial ownership regression coverage.

- Updated dependencies [829c949]
- Updated dependencies [6e3755c]
- Updated dependencies [f1c0589]
- Updated dependencies [6566582]
- Updated dependencies [6566582]
  - @zebric/runtime-core@0.10.0
  - @zebric/notifications@0.10.0
  - @zebric/runtime-hono@0.10.0
  - @zebric/observability@0.10.0

## 0.9.0

### Patch Changes

- Updated dependencies [1e8b2eb]
- Updated dependencies [1fe47d5]
- Updated dependencies [1fe47d5]
- Updated dependencies [af85625]
  - @zebric/runtime-core@0.9.0
  - @zebric/notifications@0.9.0
  - @zebric/runtime-hono@0.9.0
  - @zebric/observability@0.9.0

## 0.8.0

### Minor Changes

- c53fff4: Add Phase 1 Live Mode with `live = true` on pages. Both Node and Workers reconcile committed entity changes through durable runtime metadata and authorized SSE or polling. Live pages refresh server-rendered main content with debounce, reconnection, dirty-form protection, state preservation, and form/control re-enhancement.

  Live Mode adds an optional top-level `[live]` Blueprint section. `reauthorize_interval_seconds` (default 30) sets how often an open live stream fully re-checks the session and read permissions; streams also re-check right before sending an invalidation. `change_retention_hours` (default 24, `0` keeps forever) prunes the `_zebric_changes` journal, and cursors older than the retained history trigger a refresh. If Live Mode setup fails for a page request, the page is served without live updates instead of failing.

### Patch Changes

- Updated dependencies [c53fff4]
  - @zebric/runtime-core@0.8.0
  - @zebric/runtime-hono@0.8.0
  - @zebric/notifications@0.8.0
  - @zebric/observability@0.8.0

## 0.7.0

### Minor Changes

- d946f63: Bring Node workflows to durable parity with Workers using SQLite and PostgreSQL job leases,
  typed step checkpoints, persistent retries and delays, transactional command receipts,
  recoverable entity trigger fanout, owned job controls, and durable command/workflow audit intents.
  Preserve Node integration support and wait for dependency loading before startup recovery.

### Patch Changes

- adb3f8e: Add portable notifications, bundled Worker plugin initialization and command handlers,
  R2 file serving and private email outboxes, shared Prometheus metrics, and D1 request
  security auditing. Normalize Worker JSON and DateTime values and reject malformed
  Node entity API input consistently. Redact nested JSON secrets from stored audit history. Establish shared SQLite/D1 conformance tests
  and document remaining platform constraints.
- Updated dependencies [adb3f8e]
- Updated dependencies [2ceb83f]
  - @zebric/runtime-core@0.7.0
  - @zebric/notifications@0.7.0
  - @zebric/runtime-hono@0.7.0
  - @zebric/observability@0.7.0

## 0.6.3

### Patch Changes

- 25fabeb: Make `zebric dev --seed` work: entities can declare a `seed` array of sample records that is inserted when the entity is empty. The quickstart blueprint now ships sample posts.
- Updated dependencies [25fabeb]
  - @zebric/runtime-core@0.6.3
  - @zebric/notifications@0.6.3
  - @zebric/runtime-hono@0.6.3
  - @zebric/observability@0.6.3

## 0.6.2

### Patch Changes

- c9b9e20: Do not initialize Better Auth when a Blueprint has no `[auth]` configuration. Public applications now use a `DisabledAuthProvider` that returns no session, so Better Auth's database tables are no longer required.
  - @zebric/runtime-core@0.6.2
  - @zebric/runtime-hono@0.6.2
  - @zebric/notifications@0.6.2
  - @zebric/observability@0.6.2

## 0.6.1

### Patch Changes

- 2269b4c: Fixed Better Auth connecting to the wrong SQLite file when a custom `databaseUrl` is passed to `createZebric()` outside dev mode. Previously, auth silently fell back to `./data/app.db` instead of the configured database, causing "no such table: user" errors on sign-up/sign-in. Auth now resolves the same database file as the rest of the engine.
  - @zebric/runtime-core@0.6.1
  - @zebric/runtime-hono@0.6.1
  - @zebric/notifications@0.6.1
  - @zebric/observability@0.6.1

## 0.5.0

### Minor Changes

- b48d68b: Realign runtime package responsibilities around shared core request, access-control, audit, and query contracts. Remove unused and compatibility-only ports, stop platform runtimes from re-exporting the core API, and make Node, Workers, and simulator query behavior conform to the same normalized access rules.

### Patch Changes

- Updated dependencies [b48d68b]
  - @zebric/runtime-core@0.5.0
  - @zebric/runtime-hono@0.5.0
  - @zebric/notifications@0.5.0
  - @zebric/observability@0.5.0

## 0.4.0

### Minor Changes

- 48bcb96: Add the initial Zebric Agent package and typed query filtering for agent-facing skill collection actions.

### Patch Changes

- e0da6cd: Add write-protected entity fields and enforce them end to end.
  - The generated OpenAPI `Create` and `Update` request bodies now omit protected fields: the primary key, the runtime-managed timestamps (`id`, `createdAt`, `updatedAt`), and any field the blueprint denies with `access = { write = false }`. Protected fields stay in the read model, so an agent is never offered them and cannot pass them through a schema-validated Agent API or MCP tool call.
  - `QueryExecutor` (runtime-node) now strips fields the caller may not write on both `create` and `update`/`updateWhere`, honouring blueprint field-level `access.write` rules (including the "cannot write what you cannot read" fallback). Trusted system / workflow sessions bypass the filter, matching how they already bypass entity-level access checks. An update whose fields are all stripped is a no-op that returns the current record rather than erroring.

- 9200a34: Harden Zebric's authorization and webhook security boundaries.
  - Make explicit RBAC denies override allows across all assigned roles, support conditional anonymous rules, reject malformed permission patterns, and make empty or unresolved conditions fail closed.
  - Prevent record data from spoofing `$currentUser.*` conditions and require the trusted system actor identity for system-session bypasses.
  - Evaluate ownership checks against stored records, enforce row and field read access consistently, and reject unknown fields in row-access conditions.
  - Require RBAC-protected manual workflows to be exposed by their submitted page and authorize every entity/action before execution using only the applicable server-loaded record.
  - Authenticate inbound notification webhooks with a configured bearer secret or timestamped HMAC-SHA256 signature, including replay-window enforcement.

- Updated dependencies [48bcb96]
- Updated dependencies [9aa29c3]
- Updated dependencies [e0da6cd]
- Updated dependencies [9200a34]
- Updated dependencies [1df1c9a]
- Updated dependencies [4baefc7]
  - @zebric/runtime-core@0.4.0
  - @zebric/notifications@0.4.0
  - @zebric/runtime-hono@0.4.0
  - @zebric/observability@0.4.0

## 0.3.1

### Patch Changes

- Updated dependencies [29339d4]
  - @zebric/runtime-core@0.3.1
  - @zebric/notifications@0.3.1
  - @zebric/runtime-hono@0.3.1
  - @zebric/observability@0.3.1

## 0.3.0

### Minor Changes

- c6cc5a0: Add client-side blueprint widgets, conditional actions and workflow
  preconditions, stronger workflow authorization, and the runtime capabilities
  used by the dog-rescue example.

### Patch Changes

- Updated dependencies [c6cc5a0]
  - @zebric/notifications@0.3.0
  - @zebric/observability@0.3.0
  - @zebric/runtime-core@0.3.0
  - @zebric/runtime-hono@0.3.0

## 0.3.0

### Minor Changes

- Release Zebric 0.3.0 to capture the broader platform work across client-side widgets, benchmarking, diagnostics, playground improvements, and dependency/runtime updates.

### Patch Changes

- Updated dependencies
- Updated dependencies [746e092]
  - @zebric/notifications@0.3.0
  - @zebric/observability@0.3.0
  - @zebric/runtime-core@0.3.0
  - @zebric/runtime-hono@0.3.0

## 0.2.3

### Patch Changes

- cfd46f3: Fix the Zebric engine version reported by the Node runtime so it follows the package version instead of a stale hard-coded value.
- Updated dependencies [cfd46f3]
  - @zebric/notifications@0.2.3
  - @zebric/observability@0.2.3
  - @zebric/runtime-core@0.2.3
  - @zebric/runtime-hono@0.2.3
