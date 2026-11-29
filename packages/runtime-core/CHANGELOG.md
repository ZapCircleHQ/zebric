# @zebric/runtime-core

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

## 0.11.0

No changes in this release.

## 0.10.0

### Minor Changes

- 6e3755c: Add declarative MCP Apps table and detail views, blueprint validation and composition, and a transport-independent MCP server configuration hook. Views use sandboxed HTML resources and host-mediated read-only refresh while preserving existing tool authorization and text responses.
- f1c0589: Add a deterministic blueprint audit API and CLI with stable JSON findings, severity thresholds, and snapshot checking. Check all example blueprint audit snapshots in CI.
- 6566582: Support blueprint-owned filters on collection relations during policy hydration and normalize omitted nullable fields when authorizing creates. This lets active stored memberships govern example access without copied email or ownership snapshots.

  Map protected mutation and validation domain errors to client HTTP statuses on generic entity routes.

- 6566582: Resolve policy relations from stored records instead of trusting embedded request objects. Add immutable fields to prevent ownership and parent references from being reassigned after creation across Node, Workers, and simulator writes.

  Ridgeline now authorizes customer accounts and their children through admin-provisioned user-ID memberships instead of email snapshots, including server-side account lookup during creation and adversarial ownership regression coverage.

### Patch Changes

- 829c949: Submit an explicit false value for unchecked form checkboxes so saved Boolean fields can be cleared. Open the configured delete confirmation form from detail pages so deletion uses CSRF protection and the form's success redirect.

## 0.9.0

### Minor Changes

- af85625: Implement Zazzle table selection, loaded-row search, column visibility controls,
  and client pagination, with keyboard selection and Live Mode reinitialization.
  Add bounded server pagination for the main list query with lookahead and
  Previous/Next links. Render a real desktop sidebar with an accessible mobile
  toggle. Resolve global, named-pattern, and page UX defaults consistently,
  including global sticky-footer action positioning.

  Consolidate duplicate text interpolation methods while preserving nested record
  fields, named-query placeholders, and workflow payload whitespace.

### Patch Changes

- 1e8b2eb: Skip CSS entrance animations when Live Mode replaces page content so background updates do not repeatedly fade or pulse. Initial page animations and looping indicators continue to run.
- 1fe47d5: Show field values the way people read them. Detail pages now keep line breaks in `LongText` values and show `JSON`
  values pretty-printed in a monospaced block, instead of collapsing both into one paragraph. `DateTime` values now show
  the time and name the time zone (the server's, which is UTC on Cloudflare Workers) instead of only the date; `Date`
  values are unchanged. Activity feeds now use `kind`, `type` or `name` as the heading, `detail`, `description` or `message`
  as the body, and `createdAt` as the time when a record has no `title`, `summary`, `action` or `timestamp`, so
  audit-style and event-log entities no longer render as the word "Event". Values remain HTML-escaped throughout. Tables
  and lists that show `DateTime` columns now include the time, so those cells are wider.
- 1fe47d5: Extend Zazzle semantic styling to generated detail fields, related feeds,
  checklists, timelines, boards, action bars, command controls, and footers.
  Status badges, feedback, and destructive actions now use design tokens rather
  than fixed Tailwind colors. Add color-error and color-info to each built-in light
  and dark palette, and apply semantic styles to error, empty, and loading states.
  Document the blueprint design-system configuration and custom state colors.
  Load custom design-system stylesheets after built-in styles so their overrides
  take effect, preserving their declaration order.

## 0.8.0

### Minor Changes

- c53fff4: Add Phase 1 Live Mode with `live = true` on pages. Both Node and Workers reconcile committed entity changes through durable runtime metadata and authorized SSE or polling. Live pages refresh server-rendered main content with debounce, reconnection, dirty-form protection, state preservation, and form/control re-enhancement.

  Live Mode adds an optional top-level `[live]` Blueprint section. `reauthorize_interval_seconds` (default 30) sets how often an open live stream fully re-checks the session and read permissions; streams also re-check right before sending an invalidation. `change_retention_hours` (default 24, `0` keeps forever) prunes the `_zebric_changes` journal, and cursors older than the retained history trigger a refresh. If Live Mode setup fails for a page request, the page is served without live updates instead of failing.

## 0.7.0

### Minor Changes

- adb3f8e: Add portable notifications, bundled Worker plugin initialization and command handlers,
  R2 file serving and private email outboxes, shared Prometheus metrics, and D1 request
  security auditing. Normalize Worker JSON and DateTime values and reject malformed
  Node entity API input consistently. Redact nested JSON secrets from stored audit history. Establish shared SQLite/D1 conformance tests
  and document remaining platform constraints.

### Patch Changes

- 2ceb83f: Add Cloudflare Workers authentication through Better Auth on D1, mount the
  standard auth UI and API routes, and support file-backed Blueprint templates
  through bundled text imports or preloaded KV values. Inline page templates are
  now compiled as inline content instead of being interpreted as file paths.
  Workers also expose scoped entity CRUD APIs and accurate Agent API/OpenAPI
  discovery backed by Worker secret bindings and Web Crypto key verification.
  Declarative domain commands now use the shared core execution pipeline, while
  eligible database-only transactional workflows compile to atomic D1 batches
  with workflow skill routes, process-local jobs, and idempotent replay.

## 0.6.3

### Patch Changes

- 25fabeb: Make `zebric dev --seed` work: entities can declare a `seed` array of sample records that is inserted when the entity is empty. The quickstart blueprint now ships sample posts.

## 0.6.2

## 0.6.1

## 0.5.0

### Minor Changes

- b48d68b: Realign runtime package responsibilities around shared core request, access-control, audit, and query contracts. Remove unused and compatibility-only ports, stop platform runtimes from re-exporting the core API, and make Node, Workers, and simulator query behavior conform to the same normalized access rules.

## 0.4.0

### Minor Changes

- 48bcb96: Add the initial Zebric Agent package and typed query filtering for agent-facing skill collection actions.
- 9aa29c3: Add a shared navigation action bar with persistent light, dark, and automatic color modes, signed-in user controls, app-owned notification destinations, and CSRF-safe sign-out.
- 1df1c9a: Give each built-in design system (`modern`, `classic`, `friendly`, `minimal`) its own WCAG AA-contrast dark-mode palette instead of one shared gray override, and fix two contrast bugs uncovered along the way: `modern`/`friendly`'s success and warning colors were below 4.5:1 against white, and primary-colored links/focus rings/button text could become illegible once a design system's primary color no longer matched a light background. Adds two new semantic tokens, `text-on-primary` and `color-primary-text`, so custom design systems can tune button text and link/focus color independently of the button fill color.
- 4baefc7: Derive complete create and update tool inputs from explicitly published entity actions, resolve safe local OpenAPI component schemas, and expand the flagship Task Tracker MCP lifecycle.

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

## 0.3.1

### Patch Changes

- 29339d4: Add Zazzle CSS-only design systems with four built-in styles, semantic color,
  surface, spacing, radius, and typography tokens, blueprint inheritance and CSS
  extensions, and renderer integration. Preserve business values that resemble
  technical identifiers and correct double-escaping in checklist, timeline, and
  activity labels.

## 0.3.0

### Minor Changes

- c6cc5a0: Add client-side blueprint widgets, conditional actions and workflow
  preconditions, stronger workflow authorization, and the runtime capabilities
  used by the dog-rescue example.

## 0.3.0

### Minor Changes

- Release Zebric 0.3.0 to capture the broader platform work across client-side widgets, benchmarking, diagnostics, playground improvements, and dependency/runtime updates.

### Patch Changes

- 746e092: Add the browser-only Zebric simulator runtime and React simulator UI polish, including in-memory seeds, simulated auth, client-side rendering, audit events, integration outbox support, and inbound webhook simulation. Runtime core now uses `smol-toml` for blueprint parsing consistency.

## 0.2.3

### Patch Changes

- cfd46f3: Fix the Zebric engine version reported by the Node runtime so it follows the package version instead of a stale hard-coded value.
