/** `zebric init` shares its starter with `npm create zebric` so the two cannot drift. */
import { runInit } from 'create-zebric'

export { createProject } from 'create-zebric'

export async function initCommand(directory = '.'): Promise<void> {
  await runInit(directory)
}
