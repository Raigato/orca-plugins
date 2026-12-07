// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
import { assert, mockHost, mount, test } from 'orca/testing'
import * as panel from './panel'
import type { MarkdownListing } from './protocol'

type Node = { type?: string; props?: { items?: Item[] }; children?: unknown[] }
type Item = { key: string; label: string; children?: Item[] }

/** Every item label the drawn Tree holds, depth first. */
function treeLabels(root: unknown): string[] {
  const out: string[] = []
  const walkItems = (items: Item[]) => items.forEach((i) => (out.push(i.label), walkItems(i.children ?? [])))
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    const n = node as Node
    if (n.type === 'Tree') walkItems(n.props?.items ?? [])
    n.children?.forEach(visit)
  }
  visit(root)
  return out
}

const listing = (files: string[]): MarkdownListing => ({
  status: 'ok',
  workspaceId: 'ws-1',
  workspaceName: 'my-repo',
  root: '/repos/my-repo',
  files,
  truncated: false
})

test('shows only the Markdown tree and opens a file on select', async () => {
  const opened: { workspaceId: string; path: string }[] = []
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write'],
    requests: {
      'md.list': () => listing(['README.md', 'docs/guides/setup.md', 'docs/intro.md']),
      'md.open': (input) => {
        opened.push(input)
        return { opened: true }
      }
    }
  })
  const view = await mount(panel, { host })
  const tree = { role: 'tree' } as const
  assert.deepEqual(treeLabels(view.tree()), ['docs', 'guides', 'setup.md', 'intro.md', 'README.md'])
  // Small trees start fully open; the docs/ folder keeps its own row.
  assert.deepEqual([...view.expandedOf(tree)].sort(), ['d:docs', 'd:docs/guides'])

  await view.selectItem(tree, 'f:docs/intro.md')
  assert.deepEqual(opened, [{ workspaceId: 'ws-1', path: 'docs/intro.md' }])

  // Selecting a folder never opens anything.
  await view.selectItem(tree, 'd:docs')
  assert.equal(opened.length, 1)

  await view.collapse(tree, 'd:docs')
  assert.deepEqual([...view.expandedOf(tree)], ['d:docs/guides'])

  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('folds single-folder chains and filters by path', async () => {
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write'],
    requests: { 'md.list': () => listing(['a/b/c/deep.md', 'notes.md', 'other/todo.md']) }
  })
  const view = await mount(panel, { host })
  const tree = { role: 'tree' } as const
  assert.deepEqual(treeLabels(view.tree()), ['a/b/c', 'deep.md', 'other', 'todo.md', 'notes.md'])

  await view.type({ label: 'Filter Markdown files' }, 'todo')
  assert.deepEqual(treeLabels(view.tree()), ['other', 'todo.md'])
  assert.deepEqual([...view.expandedOf(tree)], ['d:other'])

  await view.type({ label: 'Filter Markdown files' }, 'zzz', { replace: true })
  assert.match(view.summary().join('\n'), /No match/)
  await view.unmount()
})

test('refreshes when the worker reports a change', async () => {
  let files = ['README.md']
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write'],
    requests: { 'md.list': () => listing(files) }
  })
  const view = await mount(panel, { host })
  files = ['README.md', 'CHANGELOG.md']
  await view.post('md.changed', { root: '/repos/my-repo' })
  assert.deepEqual(treeLabels(view.tree()), ['README.md', 'CHANGELOG.md'])
  await view.unmount()
})

test('explains when no workspace is focused', async () => {
  const host = mockHost({
    capabilities: ['workspace:read', 'workspace:write'],
    requests: { 'md.list': () => ({ status: 'no-workspace' }) }
  })
  const view = await mount(panel, { host })
  assert.match(view.summary().join('\n'), /No workspace/)
  await view.unmount()
})

test('gives well-known Markdown files their own icon', () => {
  assert.equal(panel.iconFor('README.md'), 'info')
  assert.equal(panel.iconFor('docs/Readme.markdown'), 'info')
  assert.equal(panel.iconFor('CLAUDE.md'), 'agent')
  assert.equal(panel.iconFor('pkg/AGENTS.md'), 'bot')
  assert.equal(panel.iconFor('.github/copilot-instructions.md'), 'bot')
  assert.equal(panel.iconFor('.claude/skills/x/SKILL.md'), 'zap')
  assert.equal(panel.iconFor('.claude/commands/ship.md'), 'terminal')
  assert.equal(panel.iconFor('.claude/agents/reviewer.md'), 'agent')
  assert.equal(panel.iconFor('docs/intro.md'), 'file-text')
})
