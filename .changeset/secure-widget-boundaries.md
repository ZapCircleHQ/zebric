---
"@zebric/runtime-core": patch
"@zebric/runtime-hono": patch
"@zebric/runtime-node": patch
"@zebric/runtime-worker": patch
"@zebric/agent": patch
"@zebric/mcp-server": patch
"@zebric/mcp-apps": patch
"@zebric/plugin-sdk": patch
"@zebric/observability": patch
"@zebric/react-simulator": patch
---

Enforce page authentication on widget events and lookup searches, bind widget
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
