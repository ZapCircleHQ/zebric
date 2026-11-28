# @zebric/mcp-apps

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
  - @zebric/mcp-server@0.11.1

## 0.11.0

### Patch Changes

- @zebric/mcp-server@0.11.0
  - @zebric/runtime-core@0.11.0

## 0.10.0

### Minor Changes

- 6e3755c: Add declarative MCP Apps table and detail views, blueprint validation and composition, and a transport-independent MCP server configuration hook. Views use sandboxed HTML resources and host-mediated read-only refresh while preserving existing tool authorization and text responses.

### Patch Changes

- Updated dependencies [829c949]
- Updated dependencies [6e3755c]
- Updated dependencies [f1c0589]
- Updated dependencies [6566582]
- Updated dependencies [6566582]
- Updated dependencies [6e3755c]
  - @zebric/runtime-core@0.10.0
  - @zebric/mcp-server@0.10.0
