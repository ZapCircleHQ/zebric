# @zebric/agent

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
  - @zebric/runtime-node@0.11.1

## 0.11.0

### Patch Changes

- @zebric/runtime-core@0.11.0
  - @zebric/runtime-node@0.11.0

## 0.10.0

### Minor Changes

- 6e3755c: Stop repeating the application prefix in generated tool names. When an operation ID already starts with the application name (for example, a skill named after its application), the tool is named after the operation ID alone: `task_tracker_list_tasks` instead of `task_tracker_task_tracker_list_tasks`. Other tool names are unchanged. MCP clients or agent configurations that reference the old doubled names must be updated; mutation allowlists use operation IDs and are unaffected.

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

- d8d5502: Add stateless MCP Streamable HTTP handlers for Node HTTP/S and Cloudflare Workers, with CLI transport selection, TLS, mandatory public authentication or explicit opt-in, and origin validation. Bound and validate request bodies before discovery, enforce concurrency and body-read deadlines, and cache/coalesce discovery. Preserve stdio and persistent Claude channels. Expose the agent runtime separately so Workers do not import Node authoring and CLI modules.
- 860f493: Use portable manual redirect handling with explicit redirect refusal, exclude SSE-only operations from finite JSON tools, and correct mutation descriptions. Preserve structured Agent API tool errors and support request-specific HTTP credentials and upstream fetch context while sharing discovery caching.
- Updated dependencies [d946f63]
- Updated dependencies [adb3f8e]
- Updated dependencies [2ceb83f]
  - @zebric/runtime-node@0.7.0
  - @zebric/runtime-core@0.7.0

## 0.6.3

### Patch Changes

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

## 0.4.0

### Minor Changes

- 48bcb96: Add the initial Zebric Agent package and typed query filtering for agent-facing skill collection actions.
- 4baefc7: Derive complete create and update tool inputs from explicitly published entity actions, resolve safe local OpenAPI component schemas, and expand the flagship Task Tracker MCP lifecycle.

### Patch Changes

- eb04979: Harden the MCP adapter against a hostile or compromised Zebric application. The event stream now refuses to follow redirects off the discovered origin, times out a stalled connection instead of blocking server startup, validates every server-sent event against a schema before forwarding it, and caps the bytes buffered between SSE record boundaries. Runtime tool responses are size-limited while streaming (rather than after buffering the whole body), and remote-supplied string `pattern` schemas are rejected when they are over-long or nest unbounded quantifiers that risk catastrophic backtracking.
- Updated dependencies [48bcb96]
- Updated dependencies [9aa29c3]
- Updated dependencies [e0da6cd]
- Updated dependencies [9200a34]
- Updated dependencies [1df1c9a]
- Updated dependencies [4baefc7]
  - @zebric/runtime-core@0.4.0
