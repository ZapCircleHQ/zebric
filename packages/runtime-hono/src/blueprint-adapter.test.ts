import { describe, expect, it, vi } from 'vitest'
import { injectClientIpIntoRequest, type Blueprint } from '@zebric/runtime-core'
import { BlueprintHttpAdapter } from './blueprint-adapter.js'

const blueprint = {
  version: '1',
  project: { name: 'test', version: '1', runtime: { min_version: '1' } },
  entities: [{ name: 'Task', fields: [{ name: 'id', type: 'ULID', primary_key: true }] }],
  pages: [{
    path: '/tasks',
    title: 'Tasks',
    auth: 'none',
    layout: 'list',
    queries: { tasks: { entity: 'Task' } },
  }],
} as unknown as Blueprint

function adapter() {
  const log = vi.fn()
  const instance = new BlueprintHttpAdapter({
    blueprint,
    auditLogger: { log },
    queryExecutor: {
      execute: vi.fn().mockResolvedValue([]),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      findById: vi.fn(),
    },
  })
  return { instance, log }
}

describe('BlueprintHttpAdapter client IP', () => {
  it('passes only the runtime-resolved client IP to audit records', async () => {
    const { instance, log } = adapter()
    const request = new Request('http://localhost/tasks', {
      headers: { accept: 'application/json', 'x-forwarded-for': '203.0.113.50' },
    })
    injectClientIpIntoRequest(request, '198.51.100.7')

    expect((await instance.handle(request)).status).toBe(200)
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ ipAddress: '198.51.100.7' }))
  })

  it('does not fall back to forwarding headers when no IP was resolved', async () => {
    const { instance, log } = adapter()
    const request = new Request('http://localhost/tasks', {
      headers: { accept: 'application/json', 'x-forwarded-for': '203.0.113.50' },
    })

    await instance.handle(request)
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ ipAddress: 'unknown' }))
  })
})
