import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { diagramCommand } from './diagram.js'

describe('diagramCommand', () => {
  let directory: string
  const previousExitCode = process.exitCode
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'zebric-diagram-'))
    process.exitCode = 0
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(async () => {
    process.exitCode = previousExitCode
    vi.restoreAllMocks()
    await rm(directory, { recursive: true, force: true })
  })
  const example = (name: string) => resolve(import.meta.dirname, `../../../../examples/${name}/blueprint.toml`)

  it('derives CRM command transitions and issue-board query transitions from real blueprints', async () => {
    const output = join(directory, 'crm.json')
    await diagramCommand({ blueprint: example('crm'), entity: 'Message', format: 'json', output })
    expect(process.exitCode).toBe(0)
    const graph = JSON.parse(await readFile(output, 'utf8'))
    const approve = graph.edges.find((edge: { label: string }) => edge.label === 'ApproveOutreachMessage')
    expect(approve.evidence).toBe('inferred')
    expect(graph.nodes.find((n: { id: string }) => n.id === approve.from).label).toBe('pending_review')
    expect(graph.nodes.find((n: { id: string }) => n.id === approve.to).label).toBe('approved')
    await diagramCommand({ blueprint: example('issue-board'), entity: 'Issue', field: 'qaState', format: 'json' })
    const qa = JSON.parse(vi.mocked(console.log).mock.calls.at(-1)![0])
    expect(qa.edges).toContainEqual(expect.objectContaining({ label: 'ClaimIssueForQA / step 1', evidence: 'inferred' }))
    await diagramCommand({ blueprint: example('issue-board'), view: 'workflow', workflow: 'CompleteQA' })
    expect(console.log).toHaveBeenLastCalledWith(expect.stringContaining('flowchart LR'))
  })

  it('validates selectors before writing and reports missing workflow names', async () => {
    const output = join(directory, 'graph.mmd')
    await diagramCommand({ output })
    expect(process.exitCode).toBe(1)
    await expect(readFile(output)).rejects.toThrow()
    await diagramCommand({ blueprint: example('crm'), view: 'workflow', workflow: 'Missing' })
    expect(console.error).toHaveBeenLastCalledWith(expect.stringContaining('Unknown workflow'))
  })

  it('validates blueprint input before replacing output', async () => {
    const bp = join(directory, 'blueprint.json'), output = join(directory, 'graph.json')
    await writeFile(bp, '{}')
    await writeFile(output, 'keep')
    await diagramCommand({ blueprint: bp, entity: 'Task', output })
    expect(process.exitCode).toBe(1)
    expect(console.error).toHaveBeenLastCalledWith(expect.stringContaining('Blueprint validation failed'))
    expect(await readFile(output, 'utf8')).toBe('keep')
  })
})
