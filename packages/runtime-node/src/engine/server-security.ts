import type { Context } from 'hono'
import { agentApiError } from './agent-api-error.js'
import { getCookie, setCookie } from 'hono/cookie'
import { createHash, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { injectCsrfTokenIntoRequest, type Blueprint, type AuthenticatedActor, type UserSession } from '@zebric/runtime-core'

export interface ApiKeyCredential {
  name: string
  agentId: string
  credentialId: string
  displayName: string
  roles: string[]
  scopes: string[]
  constraints?: Record<string, string[]>
}

export interface AgentAttribution {
  actorType: 'agent'
  agentId: string
  credentialId: string
  runId: string
  correlationId?: string
  requestId?: string
}

function apiKeyVerifier(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('base64url')
}

export function createApiKeyRegistry(
  entries: Array<{ token: string; credential: ApiKeyCredential }>
): Map<string, ApiKeyCredential> {
  return new Map(entries.map(({ token, credential }) => [apiKeyVerifier(token), credential]))
}

/**
 * Normalize one X-Forwarded-For entry to a bare IP. Accepts `1.2.3.4`,
 * `1.2.3.4:5678`, `::1` and `[::1]:80`; anything else is not an address.
 */
export function parseForwardedIp(entry: string): string | undefined {
  const value = entry.trim()
  if (isIP(value)) return value
  const bracketed = /^\[([^\]]+)\](?::\d{1,5})?$/.exec(value)
  if (bracketed) return isIP(bracketed[1]!) === 6 ? bracketed[1] : undefined
  const withPort = /^([^:]+):\d{1,5}$/.exec(value)
  if (withPort) return isIP(withPort[1]!) === 4 ? withPort[1] : undefined
  return undefined
}

export function getClientIp(c: Context, trustedProxyIps: readonly string[] = []): string {
  const socket = (c.env as any)?.incoming?.socket
  const peer = socket?.remoteAddress || 'unknown'
  // Only a configured proxy may assert the forwarding chain. Walk from the
  // socket toward the client and stop at the first hop no trusted proxy
  // vouches for; entries further left are client-controlled and ignored.
  if (!trustedProxyIps.includes(peer)) return peer
  const forwarded = c.req.header('x-forwarded-for')
  if (!forwarded) return peer
  let client = peer
  for (const entry of forwarded.split(',').reverse()) {
    const ip = parseForwardedIp(entry)
    if (!ip) return client
    client = ip
    if (!trustedProxyIps.includes(ip)) return ip
  }
  return client
}

export function applyRateLimiting(
  c: Context,
  rateLimitStore: Map<string, { count: number; resetAt: number }>,
  config: { max?: number; windowMs?: number; trustedProxyIps?: string[] }
): Response | void {
  const ip = getClientIp(c, config.trustedProxyIps)
  const max = config.max || 100
  const windowMs = config.windowMs || 60_000
  const now = Date.now()
  const bucket = rateLimitStore.get(ip)

  if (!bucket || now > bucket.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + windowMs })
    return
  }

  if (bucket.count >= max) {
    const retryAfterSeconds = Math.ceil((bucket.resetAt - now) / 1000)
    return agentApiError(c, 429, 'RATE_LIMITED', 'The request rate limit was exceeded', {
      retryable: true,
      details: { retryAfterSeconds },
      headers: { 'Retry-After': String(retryAfterSeconds) },
    })
  }

  bucket.count += 1
}

export async function extractCsrfToken(c: Context): Promise<string | undefined> {
  const urlToken = new URL(c.req.url).searchParams.get('_csrf')
  if (urlToken) {
    return urlToken
  }

  const contentType = c.req.header('content-type') || ''

  try {
    if (contentType.includes('application/json')) {
      const cloned = c.req.raw.clone()
      const body = await cloned.json().catch(() => undefined) as Record<string, any> | undefined
      if (body && typeof body._csrf === 'string') {
        return body._csrf
      }
    } else if (
      contentType.includes('application/x-www-form-urlencoded') ||
      contentType.includes('multipart/form-data')
    ) {
      const cloned = c.req.raw.clone()
      const form = await cloned.formData()
      const value = form.get('_csrf')
      if (typeof value === 'string') {
        return value
      }
      if (value && typeof value === 'object' && 'toString' in value) {
        return value.toString()
      }
    }
  } catch {
    return undefined
  }

  return undefined
}

export function normalizeCsrfToken(value: string | undefined): string | undefined {
  if (!value) {
    return undefined
  }
  const trimmed = value.trim()
  if (!trimmed) {
    return undefined
  }
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1)
  }
  return trimmed
}

export async function applyCsrfProtection(
  c: Context,
  csrfCookieName: string,
  apiKeys: ReadonlyMap<string, { name: string }>,
  devConfig?: { logLevel?: string }
): Promise<Response | void> {
  const pathname = new URL(c.req.url).pathname
  const isInboundEndpoint =
    pathname.startsWith('/webhooks/')
    || pathname.startsWith('/notifications/')
  if (isInboundEndpoint) {
    return
  }

  const method = c.req.method.toUpperCase()

  // Only skip CSRF for bearer tokens that resolve to a valid API key.
  // A garbage bearer token must NOT bypass CSRF, since skill routes fall
  // back to cookie-based session auth when the token is unrecognized.
  const authHeader = c.req.header('authorization') || ''
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7)
    if (apiKeys.has(apiKeyVerifier(token))) return
  }

  const isSafeMethod = method === 'GET' || method === 'HEAD' || method === 'OPTIONS'
  const existingTokenRaw = getCookie(c, csrfCookieName)
  const existingToken = normalizeCsrfToken(existingTokenRaw)

  if (isSafeMethod) {
    const token = existingToken || randomUUID()
    injectCsrfTokenIntoRequest(c.req.raw, token)
    if (!existingTokenRaw) {
      setCookie(c, csrfCookieName, token, {
        httpOnly: false,
        sameSite: 'strict',
        secure: false,
        path: '/'
      })
    }
    return
  }

  let submittedToken =
    c.req.raw.headers.get('x-csrf-token')
    || c.req.raw.headers.get('X-CSRF-Token')
    || c.req.header('x-csrf-token')
    || undefined
  if (!submittedToken) {
    submittedToken = await extractCsrfToken(c)
  }
  submittedToken = normalizeCsrfToken(submittedToken)

  if (!existingToken || !submittedToken || existingToken !== submittedToken) {
    const diagnostics = devConfig?.logLevel === 'debug'
      ? {
          method,
          path: new URL(c.req.url).pathname,
          hasCookieToken: Boolean(existingToken),
          hasSubmittedToken: Boolean(submittedToken),
          cookieTokenPreview: existingToken ? existingToken.slice(0, 8) : null,
          submittedTokenPreview: submittedToken ? submittedToken.slice(0, 8) : null
        }
      : undefined
    if (pathname.startsWith('/api/agent/') || pathname.startsWith('/api/jobs/')) {
      return agentApiError(c, 403, 'CSRF_INVALID', 'A valid CSRF token or agent bearer credential is required', {
        details: diagnostics,
      })
    }
    return Response.json(
      { error: 'Invalid CSRF token', diagnostics },
      { status: 403 }
    )
  }
}

export function applySecurityHeaders(c: Context, requestId: string, traceId: string): void {
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:"
  ].join('; ')

  c.header('X-Request-ID', requestId)
  c.header('X-Trace-ID', traceId)
  c.header('Content-Security-Policy', csp)
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  c.header('X-XSS-Protection', '1; mode=block')
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
}

export function initApiKeys(blueprint: Blueprint): Map<string, ApiKeyCredential> {
  const apiKeys = new Map<string, ApiKeyCredential>()
  const apiKeyConfigs = blueprint.auth?.apiKeys
  if (!apiKeyConfigs || apiKeyConfigs.length === 0) return apiKeys

  for (const keyConfig of apiKeyConfigs) {
    const keyValue = process.env[keyConfig.keyEnv]
    if (!keyValue) {
      console.warn(`API key "${keyConfig.name}": env var ${keyConfig.keyEnv} is not set, skipping`)
      continue
    }
    apiKeys.set(apiKeyVerifier(keyValue), {
      name: keyConfig.name,
      agentId: keyConfig.agentId ?? keyConfig.name,
      credentialId: keyConfig.credentialId ?? keyConfig.name,
      displayName: keyConfig.displayName ?? keyConfig.name,
      roles: [...(keyConfig.roles ?? [])],
      scopes: [...(keyConfig.scopes ?? [])],
      ...(keyConfig.constraints ? { constraints: keyConfig.constraints } : {}),
    })
  }

  return apiKeys
}

export function resolveApiKeySession(
  bearerToken: string,
  apiKeys: ReadonlyMap<string, { name: string } & Partial<ApiKeyCredential>>
): UserSession | null {
  const keyConfig = apiKeys.get(apiKeyVerifier(bearerToken))
  if (!keyConfig) return null
  const agentId = keyConfig.agentId ?? keyConfig.name
  const credentialId = keyConfig.credentialId ?? keyConfig.name
  const displayName = keyConfig.displayName ?? keyConfig.name
  const actor: AuthenticatedActor = {
    type: 'agent',
    id: agentId,
    credentialId,
    displayName,
    roles: [...(keyConfig.roles ?? [])],
    scopes: [...(keyConfig.scopes ?? [])],
    ...(keyConfig.constraints ? { constraints: keyConfig.constraints } : {}),
  }
  return {
    id: `apikey-${credentialId}`,
    userId: agentId,
    user: { id: agentId, name: displayName, email: '', roles: actor.roles },
    expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    createdAt: new Date(),
    actor,
  }
}

export function resolveAgentAttribution(c: Context, session: UserSession | null): AgentAttribution | undefined {
  if (session?.actor?.type !== 'agent') return undefined
  const runId = c.req.header('x-agent-run-id')?.trim()
  if (!runId) throw new Error('Invalid agent attribution: X-Agent-Run-ID is required')
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(runId)) {
    throw new Error('Invalid agent attribution: X-Agent-Run-ID must be 1-128 safe characters')
  }
  if (!session.actor.credentialId) {
    throw new Error('Invalid agent attribution: credential ID is missing')
  }
  return {
    actorType: 'agent',
    agentId: session.actor.id,
    credentialId: session.actor.credentialId,
    runId,
    ...((c as any).get?.('correlationId') ? { correlationId: (c as any).get('correlationId') } : {}),
    ...((c as any).get?.('requestId') ? { requestId: (c as any).get('requestId') } : {}),
  }
}

export function agentHasScopes(session: UserSession | null | undefined, required: string[]): boolean {
  if (session?.actor?.type !== 'agent' || required.length === 0) return true
  const granted = new Set(session.actor.scopes ?? [])
  return granted.has('*') || required.every(scope => granted.has(scope))
}
