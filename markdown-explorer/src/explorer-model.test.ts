// `orca plugin test .` runs this in Node. The panel's DOM is checked in Orca itself.
import { assert, test } from 'orca/testing'
import { allFolders, dominantStatus, folderStatuses, iconFor, visibleRows } from './explorer-model'

const files = ['README.md', 'docs/guides/setup.md', 'docs/intro.md', 'a/b/c/deep.md']
const labels = (rows: { name: string; depth: number }[]) => rows.map((r) => '  '.repeat(r.depth) + r.name)

test('lays out folders first, then files, like Orca’s explorer (no folding)', () => {
  const rows = visibleRows(files, new Set(allFolders(files)))
  assert.deepEqual(labels(rows), [
    'a',
    '  b',
    '    c',
    '      deep.md',
    'docs',
    '  guides',
    '    setup.md',
    '  intro.md',
    'README.md'
  ])
  assert.equal(rows.find((r) => r.name === 'setup.md')?.parent, 'docs/guides')
})

test('hides the children of closed folders', () => {
  const rows = visibleRows(files, new Set(['docs']))
  assert.deepEqual(labels(rows), ['a', 'docs', '  guides', '  intro.md', 'README.md'])
  assert.equal(rows.find((r) => r.path === 'docs/guides')?.expanded, false)
})

test('a filter matches anywhere in the path and opens every folder', () => {
  assert.deepEqual(labels(visibleRows(files, new Set(), 'GUIDES')), ['docs', '  guides', '    setup.md'])
  assert.deepEqual(visibleRows(files, new Set(), 'zzz'), [])
})

test('lists every folder that holds a file', () => {
  assert.deepEqual(allFolders(files).sort(), ['a', 'a/b', 'a/b/c', 'docs', 'docs/guides'])
})

test('gives well-known Markdown files their own icon', () => {
  assert.equal(iconFor('README.md'), 'info')
  assert.equal(iconFor('docs/Readme.markdown'), 'info')
  assert.equal(iconFor('CLAUDE.md'), 'claude')
  assert.equal(iconFor('pkg/CLAUDE.local.md'), 'claude')
  assert.equal(iconFor('pkg/AGENTS.md'), 'bot')
  assert.equal(iconFor('.github/copilot-instructions.md'), 'bot')
  assert.equal(iconFor('.claude/skills/x/SKILL.md'), 'zap')
  assert.equal(iconFor('.claude/commands/ship.md'), 'terminal')
  assert.equal(iconFor('.claude/agents/reviewer.md'), 'bot')
  assert.equal(iconFor('SECURITY.md'), 'triangle-alert')
  assert.equal(iconFor('docs/intro.md'), 'file-text')
})

test('colors rows with their Git status; folders take the strongest one below, as in Orca', () => {
  const statuses = {
    'docs/guides/setup.md': 'untracked',
    'docs/intro.md': 'modified',
    'a/b/c/deep.md': 'deleted'
  } as const
  const rows = visibleRows(files, new Set(allFolders(files)), '', statuses)
  const status = (path: string) => rows.find((r) => r.path === path)?.status
  assert.equal(status('docs/intro.md'), 'modified')
  assert.equal(status('docs/guides'), 'untracked')
  assert.equal(status('docs'), 'modified')
  assert.equal(status('README.md'), null)
  // A deletion marks no folder.
  assert.equal(status('a'), null)
  assert.equal(folderStatuses(statuses).has('a/b/c'), false)
  assert.equal(dominantStatus(['copied', 'renamed', 'added']), 'added')
})
