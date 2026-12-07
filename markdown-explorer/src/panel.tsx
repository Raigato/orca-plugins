// A file explorer that only shows Markdown files. The worker (src/worker.ts) lists and opens them.
import {
  atom,
  Callout,
  EmptyState,
  IconButton,
  Input,
  on,
  plugin,
  read,
  Row,
  set,
  Spinner,
  Stack,
  Text,
  Tree,
  update,
  type PanelContext,
  type IconName,
  type TreeItem
} from 'orca'
import type { MarkdownListing } from './protocol'

/** Below this many files, every folder starts open. */
const AUTO_EXPAND_LIMIT = 40

/** Icons for well-known Markdown files, by lower-case file name. */
const NAMED_ICONS: Record<string, IconName> = {
  'readme.md': 'info',
  'claude.md': 'agent',
  'claude.local.md': 'agent',
  'agents.md': 'bot',
  'agent.md': 'bot',
  'gemini.md': 'bot',
  'copilot-instructions.md': 'bot',
  'skill.md': 'zap',
  'changelog.md': 'activity',
  'contributing.md': 'hammer',
  'license.md': 'flag',
  'security.md': 'warning',
  'code_of_conduct.md': 'star',
  'todo.md': 'check'
}

/** Agent folders whose Markdown files are commands, agents or rules. */
const FOLDER_ICONS: [RegExp, IconName][] = [
  [/(^|\/)\.(claude|opencode|codex)\/commands\//i, 'terminal'],
  [/(^|\/)\.(claude|opencode|github)\/agents\//i, 'agent'],
  [/(^|\/)\.(cursor|windsurf|clinerules)(\/|$)/i, 'bot']
]

export function iconFor(path: string): IconName {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase().replace(/\.markdown$/, '.md')
  return NAMED_ICONS[name] ?? FOLDER_ICONS.find(([pattern]) => pattern.test(path))?.[1] ?? 'file-text'
}

const listing = atom<MarkdownListing | null>(null)
const loadError = atom<string | null>(null)
const filter = atom('filter', '')
/** Open folder keys; null until the person opens or closes one in this workspace. */
const expanded = atom<string[] | null>('expanded', null, { persist: 'workspace' })
const selected = atom<string | undefined>('selected', undefined, { persist: 'workspace' })

let requestSeq = 0

async function refresh(): Promise<void> {
  const seq = ++requestSeq
  try {
    const answer = await plugin.request('md.list')
    if (seq !== requestSeq) return
    set(listing, answer)
    set(loadError, null)
  } catch (error) {
    if (seq !== requestSeq) return
    set(loadError, error instanceof Error ? error.message : String(error))
  }
}

async function openFile(workspaceId: string, path: string): Promise<void> {
  try {
    await plugin.request('md.open', { workspaceId, path })
  } catch (error) {
    set(loadError, error instanceof Error ? error.message : String(error))
  }
}

export function setup(ctx: PanelContext): void {
  let lastWorkspace: string | undefined
  ctx.subscriptions.push(
    // Fires once on subscribe, then on focus and terminal changes: only a new workspace matters.
    on('workspace.changed', ({ context }) => {
      const key = context ? `${context.workspaceId ?? ''}|${context.displayName}|${context.branch}` : ''
      if (key === lastWorkspace) return
      lastWorkspace = key
      void refresh()
    }),
    plugin.on('md.changed', () => void refresh())
  )
  void refresh()
}

type Dir = { dirs: Map<string, Dir>; files: string[] }

/** Folder keys are `d:<path>`, file keys `f:<path>`, both relative to the workspace root. */
function buildTree(files: string[]): { items: TreeItem[]; dirKeys: string[] } {
  const root: Dir = { dirs: new Map(), files: [] }
  for (const file of files) {
    const parts = file.split('/')
    let node = root
    for (const part of parts.slice(0, -1)) {
      let next = node.dirs.get(part)
      if (!next) node.dirs.set(part, (next = { dirs: new Map(), files: [] }))
      node = next
    }
    node.files.push(file)
  }
  const dirKeys: string[] = []
  const toItems = (dir: Dir, prefix: string): TreeItem[] => {
    const folders = [...dir.dirs.entries()]
      .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
      .map(([name, child]): TreeItem => {
        // Fold single-folder chains into one row, as editors do: docs/guides/setup
        let label = name
        let path = prefix + name
        let node = child
        while (node.files.length === 0 && node.dirs.size === 1) {
          const [[childName, grandChild]] = [...node.dirs.entries()]
          label += '/' + childName
          path += '/' + childName
          node = grandChild
        }
        const key = 'd:' + path
        dirKeys.push(key)
        return { key, label, icon: 'folder', children: toItems(node, path + '/') }
      })
    const leaves = dir.files.map(
      (file): TreeItem => ({ key: 'f:' + file, label: file.slice(file.lastIndexOf('/') + 1), icon: iconFor(file) })
    )
    return [...folders, ...leaves]
  }
  return { items: toItems(root, ''), dirKeys }
}

function toggle(key: string, open: boolean, allDirKeys: string[], autoOpen: boolean): void {
  update(expanded, (current) => {
    const base = current ?? (autoOpen ? allDirKeys : [])
    return open ? [...new Set([...base, key])] : base.filter((k) => k !== key)
  })
}

export default function Panel() {
  const data = read(listing)
  const error = read(loadError)
  const query = read(filter).trim().toLowerCase()

  if (!data) {
    return error ? (
      <Callout tone="danger" title="Could not list Markdown files">{error}</Callout>
    ) : (
      <Spinner label="Looking for Markdown files" />
    )
  }
  if (data.status === 'no-workspace') {
    return <EmptyState icon="book" title="No workspace" description="Open a workspace to see its Markdown files." />
  }
  if (data.status === 'unsupported') {
    return <EmptyState icon="book" title={data.workspaceName} description={data.reason} />
  }

  const { workspaceId, files } = data
  const shown = query ? files.filter((f) => f.toLowerCase().includes(query)) : files
  const { items, dirKeys } = buildTree(shown)
  const autoOpen = files.length <= AUTO_EXPAND_LIMIT
  const openKeys = query ? dirKeys : (read(expanded) ?? (autoOpen ? dirKeys : []))

  return (
    <Stack gap="sm">
      <Row justify="between" align="center">
        <Text weight="semibold" truncate>
          {data.workspaceName}
        </Text>
        <Row gap="none">
          <IconButton icon="collapse" label="Collapse folders" size="xs" variant="ghost" onPress={() => set(expanded, [])} />
          <IconButton icon="refresh" label="Refresh" size="xs" variant="ghost" onPress={refresh} />
        </Row>
      </Row>
      <Input
        label="Filter Markdown files"
        labelHidden
        type="search"
        placeholder="Filter…"
        value={read(filter)}
        onChange={(value) => set(filter, value)}
      />
      {error ? <Callout tone="danger">{error}</Callout> : null}
      {items.length === 0 ? (
        <EmptyState
          icon="book"
          title={query ? 'No match' : 'No Markdown files'}
          description={query ? `Nothing matches “${read(filter)}”.` : 'This workspace has no .md files.'}
        />
      ) : (
        <Tree
          label="Markdown files"
          items={items}
          expanded={openKeys}
          selected={read(selected)}
          onToggle={({ key, expanded: isOpen }) => {
            if (!query) toggle(key, isOpen, dirKeys, autoOpen)
          }}
          onSelect={({ key }) => {
            set(selected, key)
            if (key.startsWith('f:')) void openFile(workspaceId, key.slice(2))
          }}
          onAction={({ key }) => {
            if (key.startsWith('f:')) void openFile(workspaceId, key.slice(2))
          }}
        />
      )}
      {data.truncated ? (
        <Text muted size="xs">
          Showing the first {files.length} files.
        </Text>
      ) : null}
    </Stack>
  )
}
