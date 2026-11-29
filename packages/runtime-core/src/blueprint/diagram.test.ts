import { describe, expect, it } from 'vitest'
import type { Blueprint } from '../types/blueprint.js'
import { diagramBlueprint, renderDiagramMermaid } from './diagram.js'

const blueprint = (): Blueprint => ({
  version: '1.0.0', project: { name: 'Diagram', version: '1.0.0', runtime: { min_version: '0.3.0' } },
  entities: [{ name: 'Task', fields: [{ name: 'status', type: 'Enum', values: ['draft', 'review', 'done'], default: 'draft' }] }],
  pages: [],
})

describe('blueprint diagrams', () => {
  it('uses the expression AST, retaining policies and source paths without assuming OR guards constrain state', () => {
    const bp = blueprint()
    bp.commands = [
      { name: 'Review', entity: 'Task', availableWhen: "record.status == 'draft' && actor.id != 'x'", mutations: { status: 'review' } },
      { name: 'Finish', entity: 'Task', availableWhen: "record.status in ['draft', 'review']", mutations: { status: 'done' } },
      { name: 'Override', entity: 'Task', availableWhen: "record.status == 'draft' || actor.id == 'x'", mutations: { status: 'done' } },
      { name: 'Impossible', entity: 'Task', availableWhen: "record.status == 'draft' && record.status == 'review'", mutations: { status: 'done' } },
    ]
    const graph = diagramBlueprint(bp, { view: 'lifecycle', entity: 'Task' })
    expect(graph.edges.filter(e => e.label === 'Finish')).toHaveLength(2)
    expect(graph.edges.find(e => e.label === 'Review')).toMatchObject({ evidence: 'inferred', source: ['commands', 0], details: bp.commands[0] })
    expect(graph.edges.find(e => e.label === 'Override')?.evidence).toBe('dynamic')
    expect(graph.edges.some(e => e.label === 'Impossible')).toBe(false)
    expect(graph).toEqual(diagramBlueprint(bp, { view: 'lifecycle', entity: 'Task' }))
  })

  it('does not claim a fixed destination for handlers or input-dependent mutations', () => {
    const bp = blueprint()
    bp.commands = [
      { name: 'Custom', entity: 'Task', availableWhen: "record.status == 'draft'", mutations: { status: 'done' }, handler: './custom.js' },
      { name: 'Set', entity: 'Task', mutations: { status: 'input.status' } },
      { name: 'Time', entity: 'Task', mutations: { status: 'now' } },
      { name: 'Legacy', entity: 'Task', availableWhen: { status: 'input.status' }, mutations: { status: 'done' } },
    ]
    const graph = diagramBlueprint(bp, { view: 'lifecycle', entity: 'Task' })
    expect(graph.edges.every(e => e.evidence === 'dynamic')).toBe(true)
    expect(graph.nodes.find(n => n.id === graph.edges[0]!.to)?.kind).toBe('unknown')
  })

  it('extracts query write guards, never assuming entry preconditions survive earlier writes', () => {
    const bp = blueprint()
    bp.workflows = [{ name: 'Move', trigger: { manual: true }, precondition: { 'variables.data.record.status': 'draft' }, steps: [
      { type: 'query', entity: 'Task', action: 'update', where: { status: 'draft' }, data: { status: 'review' } },
      { type: 'query', entity: 'Task', action: 'update', data: { status: '{{ variables.next }}' } },
    ] }]
    const graph = diagramBlueprint(bp, { view: 'lifecycle', entity: 'Task' })
    expect(graph.edges[0]).toMatchObject({ evidence: 'inferred', source: ['workflows', 0, 'steps', 0] })
    expect(graph.edges[1]?.evidence).toBe('dynamic')
  })

  it('joins empty branches and nested loops to subsequent steps with normal control-flow edges', () => {
    const bp = blueprint()
    bp.workflows = [{ name: 'Process', trigger: { manual: true }, enabled: false, steps: [
      { type: 'condition', if: { ok: true }, then: [{ type: 'loop', items: 'variables.items', do: [{ type: 'notify', adapter: 'console' }] }], else: [] },
      { type: 'delay', duration: 10 },
    ] }]
    const graph = diagramBlueprint(bp, { view: 'workflow', workflow: 'Process' })
    const find = (label: string) => graph.nodes.find(n => n.label.startsWith(label))!.id
    expect(graph.nodes[0]?.label).toContain('(disabled)')
    expect(graph.edges).toContainEqual(expect.objectContaining({ from: find('if'), to: find('delay'), label: 'no' }))
    expect(graph.edges).toContainEqual(expect.objectContaining({ from: find('notify'), to: find('loop'), label: 'next item' }))
    expect(graph.edges).toContainEqual(expect.objectContaining({ from: find('loop'), to: find('delay'), label: 'done / empty' }))
    expect(graph.nodes.find(n => n.id === find('notify'))?.source).toEqual(['workflows', 0, 'steps', 0, 'then', 0, 'do', 0])
  })

  it('escapes Mermaid delimiters, newlines, HTML, and directives in blueprint text', () => {
    const bp = blueprint()
    bp.commands = [{ name: 'x"]\n%%{init: {}}%%<script>', entity: 'Task', mutations: { status: 'input.status' } }]
    const output = renderDiagramMermaid(diagramBlueprint(bp, { view: 'lifecycle', entity: 'Task' }))
    expect(output).not.toContain('<script>')
    expect(output).not.toContain('%%{init:')
    expect(output).toContain('#34;#93;#10;')
    expect(output).toContain('-.->|"')
  })

  it('rejects missing targets', () => {
    expect(() => diagramBlueprint(blueprint(), { view: 'lifecycle', entity: 'Missing' })).toThrow('Unknown entity')
    expect(() => diagramBlueprint(blueprint(), { view: 'lifecycle', entity: 'Task', field: 'stage' })).toThrow('Unknown field')
    expect(() => diagramBlueprint(blueprint(), { view: 'workflow', workflow: 'Missing' })).toThrow('Unknown workflow')
  })
})
