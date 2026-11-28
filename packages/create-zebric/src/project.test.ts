import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdArgument, createProject } from './project.js'

let directory: string
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'zebric-init-')) })
afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

describe('project creation', () => {
  it('creates the canonical app in a path with spaces, with runnable scripts and a pinned CLI', async () => {
    const target = await createProject(join(directory, 'My App'))
    const packageJson = JSON.parse(await readFile(join(target, 'package.json'), 'utf8'))
    const cliPackage = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
    expect(packageJson.name).toBe('my-app')
    expect(packageJson.dependencies['@zebric/cli']).toBe(cliPackage.version)
    expect(packageJson.scripts).toEqual({ dev: 'zebric dev --seed', validate: 'zebric validate', audit: 'zebric audit' })
    expect(await readFile(join(target, '.gitignore'), 'utf8')).toContain('data/')
    const template = await readFile(new URL('../templates/blueprint.toml', import.meta.url), 'utf8')
    expect(await readFile(join(target, 'blueprint.toml'), 'utf8')).toBe(template)
  })
  it('accepts an existing empty directory', async () => {
    await createProject(directory)
    expect(await readdir(directory)).toEqual(expect.arrayContaining(['blueprint.toml', 'package.json', '.gitignore', 'README.md']))
  })
  it('preserves existing files and refuses to add files to nonempty directories', async () => {
    await writeFile(join(directory, 'notes.txt'), 'keep this')
    await expect(createProject(directory)).rejects.toThrow('Refusing to overwrite')
    expect(await readdir(directory)).toEqual(['notes.txt'])
    expect(await readFile(join(directory, 'notes.txt'), 'utf8')).toBe('keep this')
  })
  it('refuses file and symlink destinations without changing them', async () => {
    const file = join(directory, 'file')
    await writeFile(file, 'keep this')
    await expect(createProject(file)).rejects.toThrow('Refusing to overwrite')
    const link = join(directory, 'link')
    await symlink(directory, link)
    await expect(createProject(link)).rejects.toThrow('Refusing to overwrite')
    expect(await readFile(file, 'utf8')).toBe('keep this')
  })
  it('prints a portable cd argument relative to the current directory', () => {
    expect(cdArgument('/work/my-app', '/work')).toBe('my-app')
    expect(cdArgument('/work', '/work')).toBeUndefined()
    expect(cdArgument('/work/My App', '/work')).toBe('"My App"')
    expect(cdArgument('/other/app', '/work')).toBe('/other/app')
    expect(cdArgument('/other/My App', '/work')).toBe('"/other/My App"')
  })
})
