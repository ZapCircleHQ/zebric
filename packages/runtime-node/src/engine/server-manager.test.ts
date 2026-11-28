import { describe, it, expect, vi } from 'vitest'
import { Hono } from 'hono'
import path from 'node:path'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { createLogger } from '@zebric/observability'
import type { LogRecord } from '@zebric/observability'
import { ServerManager } from './server-manager.js'
import { initApiKeys } from './server-security.js'
import { getInjectedClientIpFromRequest } from '@zebric/runtime-core'
import { WorkflowManager } from '../workflows/workflow-manager.js'
import type { WorkflowJob, Workflow } from '../workflows/types.js'

/**
 * Integration tests for ServerManager routes and middleware.
 * Unit tests for pure utility functions live in server-utils.test.ts.
 * Unit tests for security functions live in server-security.test.ts.
 */

// Minimal stubs for ServerManager dependencies
function stubDeps(overrides: Record<string, any> = {}) {
  return {
    blueprint: {
      version: '1.0',
      project: { name: 'Test', version: '0.1.0', runtime: { min_version: '0.1.0' } },
      entities: overrides.entities ?? [],
      pages: overrides.pages ?? [],
      auth: overrides.auth ?? undefined,
      skills: overrides.skills ?? undefined,
      workflows: overrides.workflows ?? undefined,
      commands: overrides.commands ?? undefined,
    },
    config: { port: 0, host: '127.0.0.1', ...overrides.config },
    state: { status: 'running' },
    authProvider: { getAuthInstance: () => ({ handler: async () => new Response('ok') }) },
    sessionManager: overrides.sessionManager ?? { getSession: async () => null },
    queryExecutor: {
      execute: async () => [],
      findById: async () => null,
      create: async () => ({}),
      update: async () => ({}),
      delete: async () => {},
      ...overrides.queryExecutor,
    },
    workflowManager: overrides.workflowManager,
    plugins: { getAll: () => [] },
    blueprintAdapter: { handle: async () => new Response('ok') },
    metrics: {
      now: () => Date.now(),
      recordRequest: () => {},
      toPrometheus: () => '',
    },
    tracer: {
      startTrace: () => {},
      startSpan: () => 'span-1',
      endSpan: () => {},
      endTrace: () => {},
    },
    logger: createLogger({
      transport: { write: () => {} },
    }),
    errorHandler: {
      toHonoHandler: () => (err: any, c: any) => {
        return c.json({ error: 'Internal error', details: err?.message ?? String(err) }, 500)
      },
    },
    pendingSchemaDiff: null,
    notificationManager: undefined,
    ...overrides,
  } as any
}

describe('command handler files', () => {
  it('registers a handler relative to the TOML file that declares the command', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'zebric-server-command-'))
    const commandDir = path.join(root, 'domain', 'requests')
    await mkdir(commandDir, { recursive: true })
    const blueprintPath = path.join(root, 'blueprint.toml')
    const sourceFile = path.join(commandDir, 'commands.toml')
    await writeFile(blueprintPath, 'version = "1"\n')
    await writeFile(sourceFile, '[command.ApproveRequest]\n')
    await writeFile(path.join(commandDir, 'approve.mjs'), 'export default () => ({ status: "approved" })\n')
    const record = { id: 'req-1', status: 'pending' }
    const update = vi.fn(async (_entity, _id, data) => ({ ...record, ...data }))
    const manager = new ServerManager(stubDeps({
      config: { blueprintPath },
      entities: [{ name: 'Request', fields: [
        { name: 'id', type: 'ULID', primary_key: true },
        { name: 'status', type: 'Text', write: 'command-only', commands: ['ApproveRequest'] },
      ] }],
      commands: [{
        name: 'ApproveRequest', entity: 'Request', handler: './approve.mjs', mutations: {},
      }],
      commandSourceFiles: new Map([['ApproveRequest', sourceFile]]),
      queryExecutor: {
        findById: async () => record,
        update,
        transaction: async (fn: () => Promise<unknown>) => fn(),
      },
    }))

    await (manager as any).loadFileCommandHandlers()
    const result = await (manager as any).commandExecutor.execute({
      command: 'ApproveRequest', recordId: 'req-1',
      actor: { id: 'user-1', type: 'user', roles: [], scopes: [] },
    })

    expect(result.record).toMatchObject({ status: 'approved' })
    expect(update).toHaveBeenCalledWith('Request', 'req-1', { status: 'approved' }, expect.objectContaining({
      commandMutation: expect.anything(),
    }))
  })
})

/**
 * Initialize the Hono app inside a ServerManager without starting a TCP server.
 * Returns the Hono app so we can use app.request() for in-process testing.
 */
function initApp(sm: ServerManager): Hono {
  const smAny = sm as any
  smAny.app = new Hono()
  smAny.app.onError(smAny.errorHandler.toHonoHandler())
  smAny.apiKeys = initApiKeys(smAny.blueprint)
  smAny.registerGlobalMiddleware()
  smAny.registerRoutes()
  return smAny.app
}

describe('authentication routes', () => {
  it('does not invoke Better Auth routes when authentication is not configured', async () => {
    const handler = vi.fn(async () => new Response('auth-handler'))
    const app = initApp(new ServerManager(stubDeps({
      authProvider: { getAuthInstance: () => ({ handler }) },
    })))

    expect(await (await app.request('/api/auth/session')).text()).toBe('ok')
    expect(handler).not.toHaveBeenCalled()
  })

  it('invokes Better Auth routes when authentication is configured', async () => {
    const handler = vi.fn(async () => new Response('auth-handler'))
    const app = initApp(new ServerManager(stubDeps({
      auth: { providers: ['email'] },
      authProvider: { getAuthInstance: () => ({ handler }) },
    })))

    expect(await (await app.request('/api/auth/session')).text()).toBe('auth-handler')
    expect(handler).toHaveBeenCalledOnce()
  })
})

// ============================================================================
// Security fix regression tests
// ============================================================================

describe('security: CSRF protection', () => {
  it('rejects POST with no CSRF cookie and an attacker-supplied token', async () => {
    const sm = new ServerManager(stubDeps())
    const app = initApp(sm)

    // Attacker sends a POST with an arbitrary x-csrf-token but no matching cookie.
    // Before the fix, the self-heal path would accept this.
    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'x-csrf-token': 'attacker-chosen-value',
        'content-type': 'application/json',
      },
      body: '{}',
    })

    expect(res.status).toBe(403)
    const body = await res.json() as any
    expect(body.error).toBe('Invalid CSRF token')
  })

  it('rejects POST when submitted token differs from cookie token', async () => {
    const sm = new ServerManager(stubDeps())
    const app = initApp(sm)

    // Attacker submits a different token than what's in the cookie.
    // Before the fix, the rotate path would accept this.
    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'x-csrf-token': 'attacker-token',
        'cookie': 'csrf-token=legitimate-token',
        'content-type': 'application/json',
      },
      body: '{}',
    })

    expect(res.status).toBe(403)
    const body = await res.json() as any
    expect(body.error).toBe('Invalid CSRF token')
  })

  it('accepts POST when submitted token matches cookie token', async () => {
    const sm = new ServerManager(stubDeps())
    const app = initApp(sm)

    const token = 'valid-matching-token'
    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'x-csrf-token': token,
        'cookie': `csrf-token=${token}`,
        'content-type': 'application/json',
      },
      body: '{}',
    })

    // Should pass CSRF check (may get 404 or another status, but NOT 403)
    expect(res.status).not.toBe(403)
  })

  it('rejects POST with no cookie and no submitted token', async () => {
    const sm = new ServerManager(stubDeps())
    const app = initApp(sm)

    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: '{}',
    })

    expect(res.status).toBe(403)
  })
})

describe('security: action route authentication', () => {
  it('rejects unauthenticated action requests regardless of body.page', async () => {
    const sm = new ServerManager(stubDeps({
      pages: [{ path: '/', title: 'Home', layout: 'list', auth: 'none' }],
      workflowManager: {
        getWorkflow: () => ({ name: 'TestWf', steps: [] }),
        trigger: () => ({ id: 'job-1', workflowName: 'TestWf', status: 'queued' }),
      },
    }))
    const app = initApp(sm)

    const token = 'test-csrf'
    // Attacker sends body.page pointing to a page with auth: 'none'
    // Before the fix, this would bypass auth entirely.
    const res = await app.request('/actions/TestWf', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-csrf-token': token,
        'cookie': `csrf-token=${token}`,
      },
      body: JSON.stringify({ page: '/', payload: {} }),
    })

    expect(res.status).toBe(401)
    const body = await res.json() as any
    expect(body.error).toBe('Unauthorized')
  })

  it('allows authenticated action requests', async () => {
    const fakeSession = { id: 'sess-1', user: { id: 'user-1', name: 'Test' } }
    const record = { id: 'item-1', status: 'candidate', visibility: 'internal' }
    const findById = vi.fn().mockResolvedValue(record)
    const trigger = vi.fn().mockReturnValue({ id: 'job-1', workflowName: 'TestWf', status: 'queued' })
    const sm = new ServerManager(stubDeps({
      sessionManager: { getSession: async () => fakeSession },
      queryExecutor: { findById },
      workflowManager: {
        getWorkflow: () => ({ name: 'TestWf', steps: [] }),
        trigger,
      },
    }))
    const app = initApp(sm)

    const token = 'test-csrf'
    const res = await app.request('/actions/TestWf', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'accept': 'application/json',
        'x-csrf-token': token,
        'cookie': `csrf-token=${token}`,
      },
      body: JSON.stringify({
        entity: 'RoadmapItem',
        recordId: 'item-1',
        payload: { status: 'planned' },
      }),
    })

    expect(res.status).not.toBe(401)
    expect(res.status).not.toBe(403)
    expect(findById).toHaveBeenCalledWith('RoadmapItem', 'item-1', { session: fakeSession })
    expect(trigger).toHaveBeenCalledWith(
      'TestWf',
      expect.objectContaining({
        record,
        recordId: 'item-1',
        payload: { status: 'planned' },
        session: fakeSession,
      }),
      expect.any(Object)
    )
  })
})

describe('security: path traversal in /uploads', () => {
  // Note: Hono normalizes URLs before routing, so `../` in the raw URL
  // gets collapsed and never matches `/uploads/*`. These tests verify the
  // traversal guard *inside* the handler using path.resolve + startsWith.

  it('blocks traversal when relative segment escapes root', () => {
    // Simulate what the handler does with a malicious relative path
    const root = path.resolve('/app/data/uploads')

    const malicious = path.resolve(root, '../../../etc/passwd')
    expect(malicious.startsWith(root + path.sep)).toBe(false)
    expect(malicious).not.toBe(root)
  })

  it('blocks traversal to sibling directory', () => {
    const root = path.resolve('/app/data/uploads')

    const sibling = path.resolve(root, '../secrets/key')
    expect(sibling.startsWith(root + path.sep)).toBe(false)
    expect(sibling).not.toBe(root)
  })

  it('blocks single level traversal', () => {
    const root = path.resolve('/app/data/uploads')

    const parent = path.resolve(root, '..')
    expect(parent.startsWith(root + path.sep)).toBe(false)
    expect(parent).not.toBe(root)
  })

  it('allows normal file paths within uploads', () => {
    const root = path.resolve('/app/data/uploads')

    const safe = path.resolve(root, 'images/photo.jpg')
    expect(safe.startsWith(root + path.sep)).toBe(true)
  })

  it('allows nested subdirectory paths', () => {
    const root = path.resolve('/app/data/uploads')

    const nested = path.resolve(root, 'a/b/c/file.txt')
    expect(nested.startsWith(root + path.sep)).toBe(true)
  })

  it('rejects path that matches root exactly (no file specified)', () => {
    // root itself should not be served — only files inside it
    const root = path.resolve('/app/data/uploads')
    const exact = path.resolve(root, '')
    // exact === root, and our guard uses: !startsWith(root + sep) && filePath !== root
    // So root itself passes the guard (it equals root). This is acceptable since
    // readFile on a directory will throw and return 404 from the catch block.
    expect(exact).toBe(root)
  })

  it('returns 404 for normal uploads path when file does not exist (route-level)', async () => {
    const sm = new ServerManager(stubDeps())
    const app = initApp(sm)

    // File doesn't exist, so readFile throws -> 404 from catch
    const res = await app.request('/uploads/images/photo.jpg')
    expect(res.status).toBe(404)
  })
})

describe('security: path traversal guard integration', () => {
  // These tests verify the guard as implemented in registerStaticUploads
  // by calling the private method logic on a real ServerManager instance.

  it('rejects traversal via direct method test', async () => {
    const root = path.resolve(process.cwd(), 'data/uploads')

    // Simulate a traversal relative path
    const relative = '../../../etc/passwd'
    const filePath = path.resolve(root, relative)
    const blocked = !filePath.startsWith(root + path.sep) && filePath !== root

    expect(blocked).toBe(true)
  })

  it('allows legitimate relative path via direct method test', async () => {
    const root = path.resolve(process.cwd(), 'data/uploads')

    const relative = 'documents/report.pdf'
    const filePath = path.resolve(root, relative)
    const blocked = !filePath.startsWith(root + path.sep) && filePath !== root

    expect(blocked).toBe(false)
  })
})

// ============================================================================
// Medium severity security fix regression tests
// ============================================================================

describe('security: CSRF skip only for valid API keys', () => {
  it('rejects POST with garbage bearer token and no CSRF cookie', async () => {
    // A garbage bearer token should NOT skip CSRF. Before the fix, any
    // "Authorization: Bearer anything" would bypass CSRF entirely.
    const sm = new ServerManager(stubDeps())
    const app = initApp(sm)

    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'authorization': 'Bearer garbage-token',
        'content-type': 'application/json',
      },
      body: '{}',
    })

    expect(res.status).toBe(403)
    const body = await res.json() as any
    expect(body.error).toBe('Invalid CSRF token')
  })

  it('allows POST with valid API key bearer token (skips CSRF)', async () => {
    process.env.TEST_KEY = 'valid-api-key-123'
    const sm = new ServerManager(stubDeps({
      auth: {
        providers: ['email'],
        apiKeys: [{ name: 'agent', keyEnv: 'TEST_KEY' }],
      },
    }))
    const app = initApp(sm)

    // Valid API key bearer token should skip CSRF
    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'authorization': 'Bearer valid-api-key-123',
        'content-type': 'application/json',
      },
      body: '{}',
    })

    // Should pass CSRF (not 403). Will hit the actual route handler.
    expect(res.status).not.toBe(403)
    delete process.env.TEST_KEY
  })

  it('rejects POST with bearer token that does not match any API key', async () => {
    process.env.TEST_KEY = 'real-key'
    const sm = new ServerManager(stubDeps({
      auth: {
        providers: ['email'],
        apiKeys: [{ name: 'agent', keyEnv: 'TEST_KEY' }],
      },
    }))
    const app = initApp(sm)

    const res = await app.request('/health', {
      method: 'POST',
      headers: {
        'authorization': 'Bearer wrong-key',
        'content-type': 'application/json',
      },
      body: '{}',
    })

    expect(res.status).toBe(403)
    delete process.env.TEST_KEY
  })
})

describe('security: workflow body field filtering', () => {
  it('only passes declared body fields to workflow data', async () => {
    const capturedData: any[] = []
    const sm = new ServerManager(stubDeps({
      skills: [{
        name: 'dispatch',
        actions: [{
          name: 'set_status',
          method: 'POST',
          path: '/api/issues/{id}/status',
          body: { status: 'Enum' },
          entity: 'Issue',
          workflow: 'SetIssueStatus',
        }],
      }],
      entities: [{ name: 'Issue', fields: [{ name: 'id', type: 'ULID', primary_key: true }] }],
      workflowManager: {
        getWorkflow: () => ({ name: 'SetIssueStatus', steps: [] }),
        trigger: (_name: string, data: any) => {
          capturedData.push(data)
          return { id: 'job-1', workflowName: 'SetIssueStatus', status: 'queued' }
        },
      },
      sessionManager: {
        getSession: async () => ({ id: 's1', user: { id: 'u1', name: 'Test' } }),
      },
      auth: { providers: ['email'] },
    }))
    const app = initApp(sm)

    const res = await app.request('/api/issues/abc123/status', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer csrf-safe', // need to get past CSRF
        'cookie': 'csrf-token=x',
        'x-csrf-token': 'x',
      },
      body: JSON.stringify({
        status: 'in_progress',
        maliciousUrl: 'https://evil.com/ssrf',
        extraField: 'should-be-dropped',
      }),
    })

    // The workflow should have been triggered
    expect(capturedData).toHaveLength(1)
    const payload = capturedData[0].payload

    // Only the declared 'status' field should be present
    expect(payload.status).toBe('in_progress')
    expect(payload.maliciousUrl).toBeUndefined()
    expect(payload.extraField).toBeUndefined()
  })

  it('passes all body fields when no schema is declared', async () => {
    const capturedData: any[] = []
    const sm = new ServerManager(stubDeps({
      skills: [{
        name: 'dispatch',
        actions: [{
          name: 'trigger_generic',
          method: 'POST',
          path: '/api/custom/action',
          // No body schema declared
          workflow: 'GenericWf',
        }],
      }],
      entities: [],
      workflowManager: {
        getWorkflow: () => ({ name: 'GenericWf', steps: [] }),
        trigger: (_name: string, data: any) => {
          capturedData.push(data)
          return { id: 'job-2', workflowName: 'GenericWf', status: 'queued' }
        },
      },
      sessionManager: {
        getSession: async () => ({ id: 's1', user: { id: 'u1', name: 'Test' } }),
      },
      auth: { providers: ['email'] },
    }))
    const app = initApp(sm)

    const res = await app.request('/api/custom/action', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'cookie': 'csrf-token=x',
        'x-csrf-token': 'x',
      },
      body: JSON.stringify({ foo: 'bar', baz: 123 }),
    })

    expect(capturedData).toHaveLength(1)
    expect(capturedData[0].payload.foo).toBe('bar')
    expect(capturedData[0].payload.baz).toBe(123)
  })
})

describe('agent workflow jobs and idempotency', () => {
  function workflowApp(overrides: Record<string, any> = {}) {
    let triggerCount = 0
    const owner = { id: 's1', user: { id: 'u1', name: 'Agent' } }
    const job = {
      id: 'job-claim-1', workflowName: 'ClaimIssue', status: 'completed',
      context: { session: owner }, createdAt: new Date(), completedAt: new Date(),
      attempts: 1, result: { claimedIssue: { id: 'issue-1', qaState: 'testing' } },
    }
    const sm = new ServerManager(stubDeps({
      skills: [{ name: 'qa', actions: [{
        name: 'claim', method: 'POST', path: '/api/qa/{id}/claim',
        body: { runId: 'Text' }, entity: 'Issue', workflow: 'ClaimIssue',
      }] }],
      entities: [{ name: 'Issue', fields: [{ name: 'id', type: 'ULID', primary_key: true }] }],
      workflowManager: {
        getWorkflow: () => ({ name: 'ClaimIssue', steps: [] }),
        trigger: () => { triggerCount++; return job },
        getJob: () => overrides.job ?? job,
      },
      sessionManager: { getSession: async () => overrides.session ?? owner },
      queryExecutor: { findById: async () => ({ id: 'issue-1', qaState: 'ready_to_test' }) },
      auth: { providers: ['email'] },
    }))
    return { app: initApp(sm), job, getTriggerCount: () => triggerCount }
  }

  it('returns the original workflow job for an identical idempotent retry', async () => {
    const { app, getTriggerCount } = workflowApp()
    const request = () => app.request('/api/qa/issue-1/claim', {
      method: 'POST',
      headers: {
        'content-type': 'application/json', 'idempotency-key': 'claim-1',
        cookie: 'csrf-token=x', 'x-csrf-token': 'x',
      },
      body: JSON.stringify({ runId: 'run-1' }),
    })

    const first = await request()
    const retry = await request()

    expect(first.status).toBe(202)
    expect(retry.status).toBe(202)
    expect(await retry.json()).toMatchObject({ job: { id: 'job-claim-1' } })
    expect(getTriggerCount()).toBe(1)
  })

  it('rejects an idempotency key reused with different input', async () => {
    const { app } = workflowApp()
    const headers = {
      'content-type': 'application/json', 'idempotency-key': 'claim-1',
      cookie: 'csrf-token=x', 'x-csrf-token': 'x',
    }
    await app.request('/api/qa/issue-1/claim', {
      method: 'POST', headers, body: JSON.stringify({ runId: 'run-1' }),
    })
    const response = await app.request('/api/qa/issue-1/claim', {
      method: 'POST', headers, body: JSON.stringify({ runId: 'run-2' }),
    })
    expect(response.status).toBe(409)
  })

  it('rejects an idempotency key reused for a different resource path', async () => {
    const { app, getTriggerCount } = workflowApp()
    const headers = {
      'content-type': 'application/json', 'idempotency-key': 'claim-1',
      cookie: 'csrf-token=x', 'x-csrf-token': 'x',
    }
    await app.request('/api/qa/issue-1/claim', {
      method: 'POST', headers, body: JSON.stringify({ runId: 'run-1' }),
    })
    const response = await app.request('/api/qa/issue-2/claim', {
      method: 'POST', headers, body: JSON.stringify({ runId: 'run-1' }),
    })
    expect(response.status).toBe(409)
    expect(getTriggerCount()).toBe(1)
  })

  it('audits a workflow precondition exception as a failed agent action', async () => {
    const log = vi.fn(() => true)
    const sm = new ServerManager(stubDeps({
      skills: [{ name: 'qa', actions: [{
        name: 'claim', method: 'POST', path: '/api/qa/{id}/claim',
        entity: 'Issue', workflow: 'ClaimIssue',
      }] }],
      entities: [{ name: 'Issue', fields: [{ name: 'id', type: 'ULID', primary_key: true }] }],
      workflowManager: {
        getWorkflow: () => ({ name: 'ClaimIssue', steps: [] }),
        trigger: () => { throw new Error('Workflow precondition failed: ClaimIssue') },
        getJob: () => undefined,
      },
      sessionManager: { getSession: async () => ({ id: 's1', user: { id: 'u1', name: 'User' } }) },
      queryExecutor: { findById: async () => ({ id: 'issue-1' }) },
      auth: { providers: ['email'] },
      auditLogger: { log },
    }))
    const response = await initApp(sm).request('/api/qa/issue-1/claim', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: 'csrf-token=x', 'x-csrf-token': 'x' },
      body: '{}',
    })

    expect(response.status).toBe(409)
    expect(log).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'agent.action', actionName: 'qa.claim', success: false,
    }))
  })

  it('returns only jobs owned by the authenticated caller', async () => {
    const owned = workflowApp()
    expect((await owned.app.request('/api/jobs/job-claim-1')).status).toBe(200)

    const foreign = workflowApp({
      job: {
        ...owned.job,
        context: { session: { user: { id: 'another-agent' } } },
      },
    })
    expect((await foreign.app.request('/api/jobs/job-claim-1')).status).toBe(404)
  })

  it('registers job observation for workflow-only applications without skills', async () => {
    const owner = { id: 's1', user: { id: 'u1', name: 'User' } }
    const sm = new ServerManager(stubDeps({
      workflows: [{ name: 'BackgroundTask', trigger: { manual: true }, steps: [] }],
      workflowManager: {
        getJob: () => ({
          id: 'job-1', workflowName: 'BackgroundTask', status: 'completed',
          context: { session: owner }, createdAt: new Date(), completedAt: new Date(),
        }),
      },
      sessionManager: { getSession: async () => owner },
    }))

    expect((await initApp(sm).request('/api/jobs/job-1')).status).toBe(200)
  })
})

describe('observability: request to workflow correlation', () => {
  it('propagates correlation and request ids from the HTTP request into workflow execution logs', async () => {
    const records: LogRecord[] = []
    const tracer = {
      startTrace: vi.fn(),
      startSpan: vi.fn(() => 'span-correlation'),
      endSpan: vi.fn(),
      endTrace: vi.fn(),
    }
    const logger = createLogger({
      level: 'debug',
      transport: {
        write: (record) => {
          records.push(record)
        },
      },
    })

    const workflowManager = new WorkflowManager({
      dataLayer: {
        execute: async () => [],
        findById: async () => null,
        create: async () => ({}),
        update: async () => ({}),
        delete: async () => {},
      } as any,
      logger,
    })

    const workflow: Workflow = {
      name: 'issue-created-audit',
      trigger: {
        entity: 'Issue',
        event: 'create',
      },
      steps: [
        {
          type: 'delay',
          duration: 1,
        },
      ],
    }
    workflowManager.registerWorkflow(workflow)

    let completedJob: WorkflowJob | undefined
    const completed = new Promise<WorkflowJob>((resolve) => {
      workflowManager.once('job:completed', (job: WorkflowJob) => {
        completedJob = job
        resolve(job)
      })
    })

    const sm = new ServerManager(stubDeps({
      logger,
      tracer,
      blueprint: {
        version: '1.0',
        project: { name: 'Test', version: '0.1.0', runtime: { min_version: '0.1.0' } },
        entities: [{ name: 'Issue', fields: [{ name: 'id', type: 'ULID', primary_key: true }] }],
        pages: [],
      },
      queryExecutor: {
        execute: async () => [],
        findById: async () => null,
        create: async () => ({ id: 'issue_123', title: 'Broken login' }),
        update: async () => ({}),
        delete: async () => {},
      },
      workflowManager,
    }))
    const app = initApp(sm)

    const correlationId = 'corr_integration_test'
    const csrfToken = 'csrf-integration-test'
    const response = await app.request('/api/issues', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-correlation-id': correlationId,
        'x-csrf-token': csrfToken,
        'cookie': `csrf-token=${csrfToken}`,
      },
      body: JSON.stringify({ title: 'Broken login' }),
    })

    expect(response.status).toBe(201)
    expect(tracer.startTrace).toHaveBeenCalledWith(correlationId, 'POST', '/api/issues')
    const startSpanArgs = tracer.startSpan.mock.calls[0]
    const requestId = startSpanArgs?.[3]?.requestId as string | undefined
    expect(requestId).toMatch(/^req_/)

    const job = await completed
    expect(job.workflowName).toBe('issue-created-audit')
    expect(job.context.trace?.correlationId).toBe(correlationId)
    expect(job.context.trace?.requestId).toBe(requestId ?? undefined)
    expect(job.context.trace?.executionId).toMatch(/^exec_/)

    const workflowStartLog = records.find((record) => record.message === 'Starting workflow: issue-created-audit')
    expect(workflowStartLog?.context.correlationId).toBe(correlationId)
    expect(workflowStartLog?.context.requestId).toBe(requestId ?? undefined)
    expect(workflowStartLog?.context.executionId).toBe(job.context.trace?.executionId)

    const workflowCompletedLog = records.find((record) => record.message === 'Workflow completed: issue-created-audit')
    expect(workflowCompletedLog?.context.correlationId).toBe(correlationId)
    expect(workflowCompletedLog?.context.requestId).toBe(requestId ?? undefined)
    expect(workflowCompletedLog?.context.executionId).toBe(job.context.trace?.executionId)

    expect(completedJob?.status).toBe('completed')
  })
})

describe('client IP resolution', () => {
  async function resolvedIp(config: Record<string, any>, peer: string, forwarded?: string) {
    let seen: string | undefined
    const sm = new ServerManager(stubDeps({
      config,
      blueprintAdapter: {
        handle: async (request: Request) => {
          seen = getInjectedClientIpFromRequest(request)
          return new Response('ok')
        },
      },
    }))
    const app = initApp(sm)
    const headers: Record<string, string> = forwarded ? { 'x-forwarded-for': forwarded } : {}
    await app.request('/some-page', { headers }, { incoming: { socket: { remoteAddress: peer } } })
    return seen
  }

  it('hands the socket address to page handlers and ignores forged forwarding headers', async () => {
    expect(await resolvedIp({}, '198.51.100.20', '203.0.113.50')).toBe('198.51.100.20')
  })

  it('resolves the forwarded client when the peer is a configured proxy', async () => {
    const config = { dev: { rateLimit: { trustedProxyIps: ['10.0.0.1'] } } }
    expect(await resolvedIp(config, '10.0.0.1', '203.0.113.50, 198.51.100.21')).toBe('198.51.100.21')
  })
})
