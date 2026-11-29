# @zebric/observability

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

No changes in this release.

## 0.9.0

## 0.8.0

## 0.7.0

## 0.6.3

## 0.6.2

## 0.6.1

## 0.5.0

## 0.4.0

## 0.3.1

## 0.3.0

### Minor Changes

- c6cc5a0: Add client-side blueprint widgets, conditional actions and workflow
  preconditions, stronger workflow authorization, and the runtime capabilities
  used by the dog-rescue example.

## 0.3.0

### Minor Changes

- Release Zebric 0.3.0 to capture the broader platform work across client-side widgets, benchmarking, diagnostics, playground improvements, and dependency/runtime updates.

## 0.2.3

### Patch Changes

- cfd46f3: Fix the Zebric engine version reported by the Node runtime so it follows the package version instead of a stale hard-coded value.
