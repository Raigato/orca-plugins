// The Markdown tree as rows, the way Orca's file explorer lays them out: no DOM, so tests run in Node.
import type { IconId } from './icons'
import type { GitFileStatus } from './protocol'

/** Orca's STATUS_LABELS. */
export const STATUS_LABELS: Record<GitFileStatus, string> = {
  modified: 'M',
  added: 'A',
  deleted: 'D',
  renamed: 'R',
  untracked: 'U',
  copied: 'C'
}

/** Orca's STATUS_PRIORITY: when a path has several statuses, the strongest one shows. */
const STATUS_PRIORITY: Record<GitFileStatus, number> = {
  deleted: 5,
  modified: 4,
  added: 3,
  untracked: 3,
  renamed: 2,
  copied: 1
}

export function dominantStatus(statuses: Iterable<GitFileStatus>): GitFileStatus | null {
  let best: GitFileStatus | null = null
  for (const status of statuses) if (best === null || STATUS_PRIORITY[status] > STATUS_PRIORITY[best]) best = status
  return best
}

/** Orca's buildFolderStatusMap: each folder takes the strongest status below it; deletions don't climb. */
export function folderStatuses(statuses: Record<string, GitFileStatus>): Map<string, GitFileStatus> {
  const below = new Map<string, GitFileStatus[]>()
  for (const [path, status] of Object.entries(statuses)) {
    if (status === 'deleted') continue
    const parts = path.split('/')
    for (let i = 1; i < parts.length; i++) {
      const folder = parts.slice(0, i).join('/')
      below.set(folder, [...(below.get(folder) ?? []), status])
    }
  }
  return new Map([...below].map(([folder, list]) => [folder, dominantStatus(list)!]))
}

/** Below this many files, every folder starts open. */
export const AUTO_EXPAND_LIMIT = 40

/** Icons for well-known Markdown files, by lower-case file name. */
const NAMED_ICONS: Record<string, IconId> = {
  'readme.md': 'info',
  'claude.md': 'claude',
  'claude.local.md': 'claude',
  'agents.md': 'bot',
  'agent.md': 'bot',
  'gemini.md': 'bot',
  'copilot-instructions.md': 'bot',
  'skill.md': 'zap',
  'changelog.md': 'activity',
  'contributing.md': 'hammer',
  'license.md': 'flag',
  'security.md': 'triangle-alert',
  'code_of_conduct.md': 'star',
  'todo.md': 'check'
}

/** Agent folders whose Markdown files are commands, agents or rules. */
const FOLDER_ICONS: [RegExp, IconId][] = [
  [/(^|\/)\.(claude|opencode|codex)\/commands\//i, 'terminal'],
  [/(^|\/)\.(claude|opencode|github)\/agents\//i, 'bot'],
  [/(^|\/)\.(cursor|windsurf|clinerules)(\/|$)/i, 'bot']
]

export function iconFor(path: string): IconId {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase().replace(/\.markdown$/, '.md')
  return NAMED_ICONS[name] ?? FOLDER_ICONS.find(([pattern]) => pattern.test(path))?.[1] ?? 'file-text'
}

/** One visible line of the tree. `path` is relative to the workspace root. */
export type Row = {
  path: string
  name: string
  depth: number
  isDirectory: boolean
  /** Folders only. */
  expanded: boolean
  /** Folder path, or the path of a file's folder ('' at the root). */
  parent: string
  status: GitFileStatus | null
}

type Dir = { dirs: Map<string, Dir>; files: string[] }

function toDirTree(files: string[]): Dir {
  const root: Dir = { dirs: new Map(), files: [] }
  for (const file of files) {
    let node = root
    for (const part of file.split('/').slice(0, -1)) {
      let next = node.dirs.get(part)
      if (!next) node.dirs.set(part, (next = { dirs: new Map(), files: [] }))
      node = next
    }
    node.files.push(file)
  }
  return root
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true })

/** Every folder path holding at least one of `files`. */
export function allFolders(files: string[]): string[] {
  const out = new Set<string>()
  for (const file of files) {
    const parts = file.split('/')
    for (let i = 1; i < parts.length; i++) out.add(parts.slice(0, i).join('/'))
  }
  return [...out]
}

export function filterFiles(files: string[], query: string): string[] {
  const q = query.trim().toLowerCase()
  return q ? files.filter((f) => f.toLowerCase().includes(q)) : files
}

/**
 * The rows to draw, folders first then files, each sorted by name; children of closed folders are
 * left out. While filtering every matching folder is open.
 */
export function visibleRows(
  files: string[],
  expanded: ReadonlySet<string>,
  query = '',
  statuses: Record<string, GitFileStatus> = {}
): Row[] {
  const folders = folderStatuses(statuses)
  const shown = filterFiles(files, query)
  const isOpen = query.trim() ? () => true : (path: string) => expanded.has(path)
  const rows: Row[] = []
  const walk = (dir: Dir, prefix: string, depth: number) => {
    for (const [name, child] of [...dir.dirs.entries()].sort(([a], [b]) => byName(a, b))) {
      const path = prefix + name
      const open = isOpen(path)
      rows.push({
        path,
        name,
        depth,
        isDirectory: true,
        expanded: open,
        parent: prefix.slice(0, -1),
        status: folders.get(path) ?? null
      })
      if (open) walk(child, path + '/', depth + 1)
    }
    for (const file of [...dir.files].sort((a, b) => byName(a.slice(a.lastIndexOf('/') + 1), b.slice(b.lastIndexOf('/') + 1)))) {
      rows.push({
        path: file,
        name: file.slice(file.lastIndexOf('/') + 1),
        depth,
        isDirectory: false,
        expanded: false,
        parent: prefix.slice(0, -1),
        status: statuses[file] ?? null
      })
    }
  }
  walk(toDirTree(shown), '', 0)
  return rows
}
