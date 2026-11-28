import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { BlueprintLoader } from '@zebric/runtime-node'
import { createProject } from './init.js'

let directory: string
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'zebric-init-')) })
afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

describe('zebric init', () => {
  it('creates a starter that this runtime loads, pinned to this CLI version', async () => {
    const target = await createProject(join(directory, 'app'))
    const packageJson = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'))
    const cliPackage = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'))
    expect(packageJson.dependencies['@zebric/cli']).toBe(cliPackage.version)
    const blueprint = await new BlueprintLoader().load(join(target, 'blueprint.toml'))
    expect(blueprint.entities[0]?.seed).toHaveLength(3)
    expect(blueprint.pages.find(page => page.path === '/posts/new')?.auth).toBe('required')
  })
})
