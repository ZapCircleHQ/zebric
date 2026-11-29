import type { AccessCondition, Blueprint, WorkflowStep } from '../types/blueprint.js'
import { parseExpression, type ExpressionNode } from '../policy/expression.js'

export type BlueprintPath = Array<string | number>
export interface DiagramNode {
  id: string
  label: string
  kind: 'state' | 'step' | 'condition' | 'trigger' | 'end' | 'unknown'
  source: BlueprintPath
  details?: unknown
}
export interface DiagramEdge {
  from: string
  to: string
  label: string
  source: BlueprintPath
  evidence: 'declared' | 'inferred' | 'dynamic'
  details?: unknown
}
export interface BlueprintDiagram {
  version: 1
  view: 'lifecycle' | 'workflow'
  title: string
  notes: string[]
  nodes: DiagramNode[]
  edges: DiagramEdge[]
}
export type DiagramOptions =
  | { view: 'lifecycle'; entity: string; field?: string }
  | { view: 'workflow'; workflow: string }

/** A static projection of declarations, never an execution or reachability proof. */
export function diagramBlueprint(blueprint: Blueprint, options: DiagramOptions): BlueprintDiagram {
  const graph: BlueprintDiagram = {
    version: 1, view: options.view, title: '', nodes: [], edges: [],
    notes: ['Static blueprint projection. Guards, policies, failures, and runtime data can prevent a depicted transition. Source paths address the composed blueprint.'],
  }
  const node = (label: string, kind: DiagramNode['kind'], source: BlueprintPath, details?: unknown): string => {
    const id = `n${graph.nodes.length}`
    graph.nodes.push({ id, label, kind, source, ...(details === undefined ? {} : { details }) })
    return id
  }
  const edge = (from: string, to: string, label: string, source: BlueprintPath,
    evidence: DiagramEdge['evidence'] = 'declared', details?: unknown): void => {
    graph.edges.push({ from, to, label, source, evidence, ...(details === undefined ? {} : { details }) })
  }

  if (options.view === 'workflow') {
    const index = blueprint.workflows?.findIndex(w => w.name === options.workflow) ?? -1
    const workflow = blueprint.workflows?.[index]
    if (!workflow) throw new Error(`Unknown workflow: ${options.workflow}`)
    graph.title = `Workflow: ${workflow.name}`
    graph.notes.push('Shows normal control flow; retry, timeout, and failure paths are not expanded.')
    const source: BlueprintPath = ['workflows', index]
    const start = node(`${workflow.name}${workflow.enabled === false ? ' (disabled)' : ''}\n${JSON.stringify(workflow.trigger)}`,
      'trigger', source, { precondition: workflow.precondition, transactional: workflow.transactional,
        retries: workflow.retries, timeout: workflow.timeout, enabled: workflow.enabled })
    const walk = (steps: WorkflowStep[], path: BlueprintPath, incoming: Array<{ id: string; label: string }>): Array<{ id: string; label: string }> => {
      let tails = incoming
      steps.forEach((step, i) => {
        const at = [...path, i]
        const suffix = step.command ?? (step.service ? `${step.service}.${step.operation}` : step.entity ?? step.adapter ?? '')
        const label = step.type === 'condition' ? `if ${JSON.stringify(step.if)}`
          : step.type === 'loop' ? `loop ${JSON.stringify(step.items ?? '')}`
            : `${step.type}${suffix ? `: ${suffix}` : ''}${step.action ? ` (${step.action})` : ''}`
        const id = node(label, ['condition', 'loop'].includes(step.type) ? 'condition' : 'step', at, step)
        tails.forEach(tail => edge(tail.id, id, tail.label, at))
        if (step.type === 'condition') {
          tails = [
            ...walk(step.then ?? [], [...at, 'then'], [{ id, label: 'yes' }]),
            ...walk(step.else ?? [], [...at, 'else'], [{ id, label: 'no' }]),
          ]
        } else if (step.type === 'loop') {
          const body = walk(step.do ?? [], [...at, 'do'], [{ id, label: 'each item' }])
          body.forEach(tail => edge(tail.id, id, tail.id === id ? 'empty body / next item' : 'next item', at))
          tails = [{ id, label: 'done / empty' }]
        } else tails = [{ id, label: '' }]
      })
      return tails
    }
    const tails = walk(workflow.steps, [...source, 'steps'], [{ id: start, label: 'precondition passes' }])
    const end = node('End', 'end', source)
    tails.forEach(tail => edge(tail.id, end, tail.label, source))
    return graph
  }

  const entityIndex = blueprint.entities.findIndex(e => e.name === options.entity)
  const entity = blueprint.entities[entityIndex]
  if (!entity) throw new Error(`Unknown entity: ${options.entity}`)
  const fieldName = options.field ?? 'status'
  const fieldIndex = entity.fields.findIndex(f => f.name === fieldName)
  const field = entity.fields[fieldIndex]
  if (!field) throw new Error(`Unknown field: ${options.entity}.${fieldName}`)
  graph.title = `Lifecycle: ${entity.name}.${fieldName}`
  graph.notes.push('Edges are inferred from command guards/mutations and workflow query writes. Dynamic values and custom handlers remain unresolved. Other write paths may exist; this is not an exhaustive state machine.')
  const fieldSource: BlueprintPath = ['entities', entityIndex, 'fields', fieldIndex]
  const states = new Map<string, string>()
  const state = (value: string): string => {
    if (!states.has(value)) states.set(value, node(`${value}${field.default === value ? ' (default)' : ''}`, 'state', fieldSource))
    return states.get(value)!
  }
  field.values?.forEach(state)
  const transition = (label: string, source: BlueprintPath, from: string[] | undefined,
    target: unknown, dynamic: boolean, details: unknown): void => {
    if (from?.length === 0) return
    const to = !dynamic && typeof target === 'string' ? state(target)
      : node(`${label}: dynamic destination`, 'unknown', source, { value: target })
    const origins = from?.length ? from.map(state) : [node(`${label}: source not resolved`, 'unknown', source)]
    origins.forEach(origin => edge(origin, to, label, source, dynamic || !from ? 'dynamic' : 'inferred', details))
  }
  blueprint.commands?.forEach((command, index) => {
    if (command.entity !== entity.name) return
    if (!(fieldName in (command.mutations ?? {})) && !command.handler) return
    const target = command.mutations?.[fieldName]
    transition(command.name, ['commands', index], guardStates(command.availableWhen, fieldName), target,
      !!command.handler || target === 'now' || typeof target !== 'string' || /^(input|record|actor)\./.test(target), command)
  })
  blueprint.workflows?.forEach((workflow, index) => {
    const visit = (steps: WorkflowStep[], path: BlueprintPath, nested: boolean): void => {
      steps.forEach((step, i) => {
        const at = [...path, i]
        if (step.type === 'query' && step.entity === entity.name && ['create', 'update'].includes(step.action) && fieldName in (step.data ?? {})) {
          const target = step.data[fieldName]
          // A workflow-level precondition applies at entry, not necessarily before later writes.
          const from = objectStates(step.where, fieldName)
          transition(`${workflow.name} / step ${i + 1}${workflow.enabled === false ? ' (disabled)' : ''}`, at, from,
            target, typeof target !== 'string' || target.includes('{{'), { workflow: workflow.name,
              enabled: workflow.enabled, precondition: workflow.precondition, nested, step })
        }
        visit(step.then ?? [], [...at, 'then'], true)
        visit(step.else ?? [], [...at, 'else'], true)
        visit(step.do ?? [], [...at, 'do'], true)
      })
    }
    visit(workflow.steps, ['workflows', index, 'steps'], false)
  })
  return graph
}

function objectStates(condition: Record<string, unknown> | undefined, field: string): string[] | undefined {
  const value = condition?.[field] ?? condition?.[`record.${field}`]
  if (typeof value === 'string' && !value.includes('{{') && !/^(\$|input\.|record\.|actor\.)/.test(value)) return [value]
  return undefined
}

function guardStates(condition: AccessCondition | undefined, field: string): string[] | undefined {
  if (typeof condition !== 'string') {
    return condition && typeof condition === 'object' ? objectStates(condition, field) : undefined
  }
  const extract = (ast: ExpressionNode): string[] | undefined => {
    if (ast.type !== 'binary') return undefined
    if (ast.operator === '&&' || ast.operator === '||') {
      const left = extract(ast.left), right = extract(ast.right)
      if (ast.operator === '||') return left && right ? [...new Set([...left, ...right])] : undefined
      return left && right ? left.filter(value => right.includes(value)) : left ?? right
    }
    const isField = (n: ExpressionNode): boolean => n.type === 'path' && n.path === `record.${field}`
    const literal = (n: ExpressionNode): string[] | undefined => n.type === 'literal' && typeof n.value === 'string' ? [n.value] : undefined
    if (ast.operator === '==') return isField(ast.left) ? literal(ast.right) : isField(ast.right) ? literal(ast.left) : undefined
    if (ast.operator === 'in' && isField(ast.left) && ast.right.type === 'array') {
      const items = ast.right.elements.map(literal)
      return items.every(item => item !== undefined) ? items.flatMap(item => item!) : undefined
    }
    return undefined
  }
  try { return extract(parseExpression(condition)) } catch { return undefined }
}

/** Escape all user text as Mermaid numeric entities; IDs are generated internally. */
export function renderDiagramMermaid(graph: BlueprintDiagram): string {
  const escape = (value: string): string => Array.from(value).map(char =>
    /[a-zA-Z0-9 .,:/_-]/.test(char) ? char : `#${char.codePointAt(0)};`).join('')
  const lines = ['flowchart LR', `  %% ${escape(graph.title)}`]
  graph.notes.forEach(note => lines.push(`  %% ${escape(note)}`))
  graph.nodes.forEach(n => lines.push(n.kind === 'condition'
    ? `  ${n.id}{"${escape(n.label)}"}` : `  ${n.id}["${escape(n.label)}"]`))
  graph.edges.forEach(e => {
    const label = escape(`${e.label}${e.evidence === 'dynamic' ? ' [unresolved]' : ''}`)
    lines.push(`  ${e.from} ${e.evidence === 'dynamic' ? '-.->' : '-->'}${label ? `|"${label}"|` : ''} ${e.to}`)
  })
  graph.nodes.filter(n => n.kind === 'unknown').forEach(n => lines.push(`  style ${n.id} stroke-dasharray: 5 5`))
  return `${lines.join('\n')}\n`
}
