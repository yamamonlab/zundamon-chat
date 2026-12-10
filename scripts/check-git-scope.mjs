#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptDir = dirname(fileURLToPath(import.meta.url))
const projectDir = dirname(scriptDir)

export function parseStatusLine(line) {
  const code = line.slice(0, 2)
  const value = line.slice(3)
  const paths = value.includes(' -> ') ? value.split(' -> ') : [value]
  return { code, paths, raw: line }
}

export function parseStatusOutput(output) {
  const normalizedOutput = output.replace(/\r?\n$/, '')
  if (normalizedOutput.length === 0) return []
  return normalizedOutput.split('\n').map(parseStatusLine)
}

function isStaged(code) {
  return code[0] !== ' ' && code[0] !== '?'
}

function normalizePath(path) {
  return path.replaceAll('\\', '/')
}

function isInScope(entry, projectRelPath) {
  return entry.paths.every((entryPath) => {
    const normalized = normalizePath(entryPath)
    return normalized === projectRelPath || normalized.startsWith(`${projectRelPath}/`)
  })
}

export function classifyStatusEntries(entries, projectRelPath) {
  const normalizedProjectPath = normalizePath(projectRelPath)
  const inScope = []
  const outOfScope = []

  for (const entry of entries) {
    if (isInScope(entry, normalizedProjectPath)) {
      inScope.push(entry)
    } else {
      outOfScope.push(entry)
    }
  }

  return {
    inScope,
    outOfScope,
    outOfScopeStaged: outOfScope.filter((entry) => isStaged(entry.code)),
  }
}

function runGit(args, cwd = projectDir) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).replace(/\r?\n$/, '')
}

function getStatusEntries(repoRoot) {
  const output = runGit(['status', '--short'], repoRoot)
  return parseStatusOutput(output)
}

function printSection(title, entries) {
  console.log(`${title}: ${entries.length}`)
  for (const entry of entries) {
    console.log(`  ${entry.raw}`)
  }
}

function main() {
  const args = new Set(process.argv.slice(2))
  const check = args.has('--check')
  const strict = args.has('--strict')
  const json = args.has('--json')

  const repoRoot = runGit(['rev-parse', '--show-toplevel'])
  const projectRelPath = normalizePath(relative(repoRoot, projectDir))
  const entries = getStatusEntries(repoRoot)
  const result = classifyStatusEntries(entries, projectRelPath)

  if (json) {
    console.log(JSON.stringify({ projectRelPath, ...result }, null, 2))
  } else {
    console.log(`Git scope: ${projectRelPath}`)
    printSection('In-scope changes', result.inScope)
    printSection('Out-of-scope changes', result.outOfScope)
  }

  if (result.outOfScopeStaged.length > 0) {
    console.error('Refusing to continue: out-of-scope staged changes detected.')
    process.exit(1)
  }

  if ((check || strict) && strict && result.outOfScope.length > 0) {
    console.error('Refusing to continue: out-of-scope changes detected under --strict.')
    process.exit(1)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main()
}
