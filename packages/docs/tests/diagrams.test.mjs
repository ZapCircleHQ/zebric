import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { BlueprintParser } from '../../runtime-core/dist/blueprint/loader.js'
import { diagramBlueprint, renderDiagramMermaid } from '../../runtime-core/dist/blueprint/diagram.js'

const page = new URL('../src/content/docs/building/diagrams.mdx', import.meta.url)

test('documented Mermaid examples match the issue-board blueprint exporter', async () => {
  const markdown = await readFile(page, 'utf8')
  const examples = [...markdown.matchAll(/^```mermaid\n([\s\S]*?)\n```/gm)].map(match => match[1])
  const source = new URL('../../../examples/issue-board/blueprint.toml', import.meta.url)
  const blueprint = new BlueprintParser().parse(await readFile(source, 'utf8'), 'toml', source.pathname)
  const expected = [
    { view: 'lifecycle', entity: 'Issue', field: 'qaState' },
    { view: 'workflow', workflow: 'CompleteQA' },
  ].map(options => renderDiagramMermaid(diagramBlueprint(blueprint, options)).trim())
  assert.deepEqual(examples, expected, 'Regenerate the docs diagrams after changing the blueprint or exporter')
})
