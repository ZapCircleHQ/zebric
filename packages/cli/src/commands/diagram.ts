import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { BlueprintValidationError, diagramBlueprint, renderDiagramMermaid } from '@zebric/runtime-core'
import { BlueprintLoader } from '@zebric/runtime-node'
import { resolveBlueprintPath } from '../blueprint-path.js'

export interface DiagramCommandOptions {
  blueprint?: string
  view?: 'lifecycle' | 'workflow'
  entity?: string
  field?: string
  workflow?: string
  format?: 'mermaid' | 'json'
  output?: string
}

export async function diagramCommand(options: DiagramCommandOptions = {}): Promise<void> {
  try {
    const view = options.view ?? 'lifecycle'
    if (view === 'lifecycle' && (!options.entity || options.workflow)) {
      throw new Error('Lifecycle view requires --entity and does not accept --workflow')
    }
    if (view === 'workflow' && (!options.workflow || options.entity || options.field)) {
      throw new Error('Workflow view requires --workflow and does not accept --entity or --field')
    }
    const blueprint = await new BlueprintLoader().load(resolveBlueprintPath(options.blueprint))
    const graph = diagramBlueprint(blueprint, view === 'workflow'
      ? { view, workflow: options.workflow! }
      : { view, entity: options.entity!, field: options.field })
    const output = options.format === 'json' ? `${JSON.stringify(graph, null, 2)}\n` : renderDiagramMermaid(graph)
    if (options.output) await writeFile(resolve(options.output), output, 'utf8')
    else console.log(output.trimEnd())
  } catch (error) {
    console.error(error instanceof BlueprintValidationError
      ? `Blueprint validation failed: ${JSON.stringify(error.structured, null, 2)}`
      : `Failed to diagram blueprint: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
