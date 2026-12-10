import assert from 'node:assert/strict'
import { test } from 'node:test'

import { classifyStatusEntries, parseStatusLine, parseStatusOutput } from './check-git-scope.mjs'

test('parseStatusLine extracts status and paths from porcelain v1 output', () => {
  assert.deepEqual(parseStatusLine(' M zundamon-chat/src/App.tsx'), {
    code: ' M',
    paths: ['zundamon-chat/src/App.tsx'],
    raw: ' M zundamon-chat/src/App.tsx',
  })

  assert.deepEqual(parseStatusLine('R  zundamon-chat/old.ts -> zundamon-chat/new.ts'), {
    code: 'R ',
    paths: ['zundamon-chat/old.ts', 'zundamon-chat/new.ts'],
    raw: 'R  zundamon-chat/old.ts -> zundamon-chat/new.ts',
  })
})

test('classifyStatusEntries separates project changes from sibling workspace changes', () => {
  const entries = [
    parseStatusLine(' M zundamon-chat/src/App.tsx'),
    parseStatusLine('A  zundamon-chat/scripts/check-git-scope.mjs'),
    parseStatusLine('?? frontend-workspace/scripts/dev.mjs'),
    parseStatusLine('M  AGENTS.md'),
  ]

  const result = classifyStatusEntries(entries, 'zundamon-chat')

  assert.equal(result.inScope.length, 2)
  assert.equal(result.outOfScope.length, 2)
  assert.equal(result.outOfScopeStaged.length, 1)
  assert.equal(result.outOfScopeStaged[0].raw, 'M  AGENTS.md')
})

test('parseStatusOutput preserves leading status spaces on the first line', () => {
  const entries = parseStatusOutput(' M zundamon-chat/README.md\n M zundamon-chat/package.json\n')

  assert.deepEqual(entries.map((entry) => entry.code), [' M', ' M'])
  assert.deepEqual(entries.map((entry) => entry.paths[0]), [
    'zundamon-chat/README.md',
    'zundamon-chat/package.json',
  ])
})
