import { describe, it, expect, vi } from 'vitest'
import {
  applyRateLimiting,
  getClientIp,
  parseForwardedIp,
  initApiKeys,
  resolveApiKeySession,
  resolveAgentAttribution,
  createApiKeyRegistry,
  normalizeCsrfToken,
} from './server-security.js'
import type { Blueprint } from '@zebric/runtime-core'
import { Hono } from 'hono'

describe('applyRateLimiting', () => {
  it('does not let forged forwarding headers bypass the rate limit', async () => {
    const app = new Hono()
    const store = new Map<string, { count: number; resetAt: number }>()
    app.use('*', async (c, next) => applyRateLimiting(c, store, { max: 1 }) ?? next())
    app.get('/', c => c.json({ ok: true }))
    expect((await app.request('/', { headers: { 'x-forwarded-for': '198.51.100.1' } })).status).toBe(200)
    expect((await app.request('/', { headers: { 'x-forwarded-for': '198.51.100.2' } })).status).toBe(429)
    expect(store.size).toBe(1)
  })

  it('returns the common retryable error envelope and Retry-After header', async () => {
    const app = new Hono()
    const store = new Map<string, { count: number; resetAt: number }>()
    app.use('*', async (c, next) => applyRateLimiting(c, store, { max: 1, windowMs: 60_000 }) ?? next())
    app.get('/api/agent/test', c => c.json({ ok: true }))

    expect((await app.request('/api/agent/test')).status).toBe(200)
    const limited = await app.request('/api/agent/test')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toMatch(/^\d+$/)
    expect(await limited.json()).toMatchObject({
      error: {
        code: 'RATE_LIMITED', message: 'The request rate limit was exceeded', retryable: true,
        details: { retryAfterSeconds: expect.any(Number) },
      },
    })
  })
})

describe('getClientIp', () => {
  const context = (peer: string, forwarded?: string) => ({
    env: { incoming: { socket: { remoteAddress: peer } } },
    req: { header: () => forwarded },
  }) as any

  it('uses the socket address unless the peer is explicitly trusted', () => {
    expect(getClientIp(context('198.51.100.1', '203.0.113.2'))).toBe('198.51.100.1')
  })

  it('walks trusted proxies from right to left and ignores spoofed prefixes', () => {
    expect(getClientIp(context('127.0.0.1', '203.0.113.9, 198.51.100.1, 10.0.0.1'),
      ['127.0.0.1', '10.0.0.1'])).toBe('198.51.100.1')
  })

  it('falls back to the peer for invalid forwarding chains', () => {
    expect(getClientIp(context('127.0.0.1', 'garbage'), ['127.0.0.1'])).toBe('127.0.0.1')
  })

  it('ignores client-prepended junk left of the proxy-appended address', () => {
    // A client sends `X-Forwarded-For: garbage`; the proxy appends the real
    // address. The client must keep its own bucket, not share the proxy's.
    expect(getClientIp(context('127.0.0.1', 'garbage, 198.51.100.1'), ['127.0.0.1'])).toBe('198.51.100.1')
    expect(getClientIp(context('127.0.0.1', '<script>, 203.0.113.9, 198.51.100.1, 10.0.0.1'),
      ['127.0.0.1', '10.0.0.1'])).toBe('198.51.100.1')
  })

  it('stops at an invalid hop instead of trusting entries beyond it', () => {
    expect(getClientIp(context('127.0.0.1', '203.0.113.9, garbage, 10.0.0.1'),
      ['127.0.0.1', '10.0.0.1'])).toBe('10.0.0.1')
  })

  it('accepts forwarding entries that include ports or bracketed IPv6', () => {
    expect(getClientIp(context('127.0.0.1', '198.51.100.1:51234'), ['127.0.0.1'])).toBe('198.51.100.1')
    expect(getClientIp(context('127.0.0.1', '[2001:db8::1]:443'), ['127.0.0.1'])).toBe('2001:db8::1')
    expect(getClientIp(context('127.0.0.1', '2001:db8::2'), ['127.0.0.1'])).toBe('2001:db8::2')
  })

  it('returns the leftmost hop when every forwarded entry is a trusted proxy', () => {
    expect(getClientIp(context('127.0.0.1', '10.0.0.2, 10.0.0.1'),
      ['127.0.0.1', '10.0.0.1', '10.0.0.2'])).toBe('10.0.0.2')
  })
})

describe('parseForwardedIp', () => {
  it.each([
    ['198.51.100.1', '198.51.100.1'],
    [' 198.51.100.1 ', '198.51.100.1'],
    ['198.51.100.1:8080', '198.51.100.1'],
    ['::1', '::1'],
    ['[::1]', '::1'],
    ['[::1]:80', '::1'],
  ])('parses %j', (entry, expected) => {
    expect(parseForwardedIp(entry)).toBe(expected)
  })

  it.each(['', 'unknown', 'garbage', '198.51.100.1:', '[198.51.100.1]:80', '999.1.1.1', '::1:80x'])(
    'rejects %j', (entry) => {
      expect(parseForwardedIp(entry)).toBeUndefined()
    })
})

function makeBlueprint(auth?: any): Blueprint {
  return {
    version: '1.0',
    project: { name: 'Test', version: '0.1.0', runtime: { min_version: '0.1.0' } },
    entities: [],
    pages: [],
    auth,
  } as any
}

describe('initApiKeys', () => {
  it('populates map from env vars', () => {
    process.env.TEST_AGENT_KEY = 'secret-key-123'

    const apiKeys = initApiKeys(makeBlueprint({
      providers: ['email'],
      apiKeys: [{ name: 'test-agent', keyEnv: 'TEST_AGENT_KEY' }],
    }))

    expect(apiKeys.size).toBe(1)
    expect([...apiKeys.values()]).toEqual([{
      name: 'test-agent',
      agentId: 'test-agent',
      credentialId: 'test-agent',
      displayName: 'test-agent',
      roles: [],
      scopes: [],
    }])
    expect([...apiKeys.keys()][0]).not.toContain('secret-key-123')

    delete process.env.TEST_AGENT_KEY
  })

  it('binds declared application roles to API-key actors and sessions', () => {
    process.env.ROLE_AGENT_KEY = 'role-secret'
    const apiKeys = initApiKeys(makeBlueprint({
      providers: ['email'],
      apiKeys: [{ name: 'operator-key', keyEnv: 'ROLE_AGENT_KEY', roles: ['operator'] }],
    }))

    const session = resolveApiKeySession('role-secret', apiKeys)
    expect(session?.actor?.roles).toEqual(['operator'])
    expect(session?.user.roles).toEqual(['operator'])
    delete process.env.ROLE_AGENT_KEY
  })

  it('warns and skips when env var is not set', () => {
    delete process.env.MISSING_KEY

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const apiKeys = initApiKeys(makeBlueprint({
      providers: ['email'],
      apiKeys: [{ name: 'ghost-agent', keyEnv: 'MISSING_KEY' }],
    }))

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('MISSING_KEY')
    )
    expect(apiKeys.size).toBe(0)

    warnSpy.mockRestore()
  })

  it('handles empty apiKeys array', () => {
    const apiKeys = initApiKeys(makeBlueprint({
      providers: ['email'],
      apiKeys: [],
    }))

    expect(apiKeys.size).toBe(0)
  })

  it('handles no auth config', () => {
    const apiKeys = initApiKeys(makeBlueprint())
    expect(apiKeys.size).toBe(0)
  })
})

describe('resolveApiKeySession', () => {
  it('returns a synthetic session for a valid API key', () => {
    const apiKeys = registry('secret-key-123', 'test-agent')

    const session = resolveApiKeySession('secret-key-123', apiKeys)
    expect(session).not.toBeNull()
    expect(session.user.id).toBe('test-agent')
    expect(session.user.name).toBe('test-agent')
    expect(session.userId).toBe('test-agent')
    expect(session.actor).toEqual({
      type: 'agent',
      id: 'test-agent',
      credentialId: 'test-agent',
      displayName: 'test-agent',
      roles: [],
      scopes: [],
    })
  })

  it('returns null for an unknown token', () => {
    const apiKeys = registry('secret-key-123', 'test-agent')

    const session = resolveApiKeySession('wrong-key', apiKeys)
    expect(session).toBeNull()
  })
})

describe('resolveAgentAttribution', () => {
  const session = resolveApiKeySession('key', createApiKeyRegistry([{ token: 'key', credential: {
    name: 'qa-key', agentId: 'qa-agent', credentialId: 'credential-7',
    displayName: 'QA Agent', roles: [], scopes: [],
  } }]))!

  it('binds the authenticated agent and credential to a bounded run ID', () => {
    const c = { req: { header: (name: string) => name === 'x-agent-run-id' ? 'run_123:retry-2' : undefined } } as any
    expect(resolveAgentAttribution(c, session)).toEqual({
      actorType: 'agent',
      agentId: 'qa-agent',
      credentialId: 'credential-7',
      runId: 'run_123:retry-2',
    })
  })

  it('rejects missing and unsafe run IDs', () => {
    expect(() => resolveAgentAttribution({ req: { header: () => undefined } } as any, session))
      .toThrow('X-Agent-Run-ID is required')
    expect(() => resolveAgentAttribution({ req: { header: () => 'run id with spaces' } } as any, session))
      .toThrow('must be 1-128 safe characters')
  })
})

function registry(token: string, name: string) {
  return createApiKeyRegistry([{ token, credential: {
    name, agentId: name, credentialId: name, displayName: name, roles: [], scopes: [],
  } }])
}

describe('normalizeCsrfToken', () => {
  it('returns undefined for empty/null values', () => {
    expect(normalizeCsrfToken(undefined)).toBeUndefined()
    expect(normalizeCsrfToken('')).toBeUndefined()
    expect(normalizeCsrfToken('  ')).toBeUndefined()
  })

  it('trims whitespace', () => {
    expect(normalizeCsrfToken('  abc  ')).toBe('abc')
  })

  it('strips surrounding double quotes', () => {
    expect(normalizeCsrfToken('"my-token"')).toBe('my-token')
  })

  it('strips surrounding single quotes', () => {
    expect(normalizeCsrfToken("'my-token'")).toBe('my-token')
  })

  it('returns plain values as-is', () => {
    expect(normalizeCsrfToken('my-token')).toBe('my-token')
  })
})
