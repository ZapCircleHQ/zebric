#!/usr/bin/env node
/** Entry point for `npm create zebric@latest [directory]`. */
import { getStarterVersion, runInit } from './project.js'

const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: npm create zebric@latest [directory]

Create the Zebric first-app starter in a new or empty directory (default: .).
Dependencies are not installed automatically.`)
} else if (args.includes('--version') || args.includes('-v')) {
  console.log(await getStarterVersion())
} else if (args.some(arg => arg.startsWith('-')) || args.length > 1) {
  console.error(`Unexpected arguments: ${args.join(' ')}\nUsage: npm create zebric@latest [directory]`)
  process.exitCode = 1
} else {
  await runInit(args[0])
}
