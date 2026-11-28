import { describe, expect, it, vi } from 'vitest'
import { Hono } from 'hono'
import type { Blueprint } from '@zebric/runtime-core'
import { registerSearchRoutes, registerWidgetRoutes } from './widget-routes.js'

function setup(auth: 'required' | 'optional' = 'required', session: any = null) {
  const blueprint = {
    pages: [{ path: '/tasks', title: 'Tasks', auth,
      widget: { kind: 'board', entity: 'Task', card: { toggles: [{ field: 'completed' }] },
        on_toggle: { update: { '$field': '!$row.$field' } } },
      form: { entity: 'Task', fields: [{ name: 'ownerId', type: 'lookup',
        lookup: { entity: 'User', search: ['name'] } }] },
    }],
  } as Blueprint
  const queryExecutor = {
    execute: vi.fn(), create: vi.fn(), delete: vi.fn(),
    findById: vi.fn().mockResolvedValue({ id: '1', completed: false }),
    update: vi.fn().mockResolvedValue({ id: '1', completed: true }),
    search: vi.fn().mockResolvedValue([{ id: '2', name: 'Ada' }]),
  }
  const deps = { blueprint, queryExecutor, sessionManager: { getSession: vi.fn().mockResolvedValue(session) } }
  const app = new Hono()
  registerWidgetRoutes(app, deps)
  registerSearchRoutes(app, deps)
  const event = (entity = 'Task', field = 'completed') => app.request('/_widget/event', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ page: '/tasks', event: 'toggle', row: { entity, id: '1' }, ctx: { field } }),
  })
  const search = () => app.request('/_widget/search?page=/tasks&field=ownerId')
  return { queryExecutor, event, search }
}

describe('widget HTTP security', () => {
  it('enforces page authentication for events and lookup searches', async () => {
    const { queryExecutor, event, search } = setup()
    expect((await event()).status).toBe(401)
    expect((await search()).status).toBe(401)
    expect(queryExecutor.findById).not.toHaveBeenCalled()
    expect(queryExecutor.update).not.toHaveBeenCalled()
    expect(queryExecutor.search).not.toHaveBeenCalled()
  })

  it('allows configured actions for authenticated users', async () => {
    const { event, search } = setup('required', { user: { id: 'user-1' } })
    expect((await event()).status).toBe(200)
    expect((await search()).status).toBe(200)
  })

  it('rejects forged entities and fields even on public widgets', async () => {
    const { queryExecutor, event } = setup('optional')
    expect((await event('User')).status).toBe(400)
    expect((await event('Task', 'ownerId')).status).toBe(400)
    expect(queryExecutor.update).not.toHaveBeenCalled()
  })

  it('does not expose internal database errors', async () => {
    const { queryExecutor, event, search } = setup('optional')
    const error = new Error('Database password and private query')
    queryExecutor.update.mockRejectedValue(error)
    queryExecutor.search.mockRejectedValue(error)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const eventResponse = await event()
      const searchResponse = await search()
      expect(eventResponse.status).toBe(500)
      expect(searchResponse.status).toBe(500)
      expect(await eventResponse.json()).toEqual({ error: 'Widget event failed' })
      expect(await searchResponse.json()).toEqual({ error: 'Search failed' })
    } finally { log.mockRestore() }
  })
})
