// Lists the Markdown files of the focused workspace and opens them in Orca's editor.
// Runs in Node on the Orca host; Orca transpiles this file when it loads.
import type { OrcaWorkerApi } from 'orca/worker'
import type { MarkdownListing } from './protocol'
import { execFile } from 'node:child_process'
import { watch, type FSWatcher } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

const MAX_FILES = 5000
const MARKDOWN = /\.(md|markdown)$/i
/** Folders the fallback walk (non-Git folders) never enters. */
const SKIPPED_DIRS = new Set(['.git', 'node_modules', '.orca', '.next', 'dist', 'build', 'out', 'coverage', '.venv', 'venv', '__pycache__', '.cache', 'target', 'vendor'])

type Workspace = { id: string; name: string; path: string; branch: string | null; hostId: string | null }

async function focusedWorkspace(orca: OrcaWorkerApi): Promise<Workspace | null> {
  const context = await orca.host.call('workspace.readContext')
  if (!context) return null
  const { workspaces } = await orca.host.call('workspace.list')
  return (
    workspaces.find((w) => w.id === context.workspaceId) ??
    workspaces.find((w) => w.name === context.displayName && w.branch === context.branch) ??
    workspaces.find((w) => w.name === context.displayName) ??
    null
  )
}

/** Tracked and untracked-but-not-ignored Markdown files, as Git sees them. */
async function gitMarkdownFiles(root: string): Promise<string[] | null> {
  const pathspecs = [':(icase)*.md', ':(icase)*.markdown']
  const opts = { cwd: root, maxBuffer: 64 * 1024 * 1024 }
  try {
    const [listed, deleted] = await Promise.all([
      run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...pathspecs], opts),
      run('git', ['ls-files', '-z', '--deleted', '--', ...pathspecs], opts)
    ])
    const gone = new Set(deleted.stdout.split('\0'))
    return [...new Set(listed.stdout.split('\0'))].filter((p) => p && !gone.has(p))
  } catch {
    return null // not a Git repository, or no git binary
  }
}

async function walkMarkdownFiles(root: string): Promise<string[]> {
  const found: string[] = []
  const pending = [root]
  while (pending.length > 0 && found.length <= MAX_FILES) {
    const dir = pending.pop()!
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) pending.push(full)
      } else if (entry.isFile() && MARKDOWN.test(entry.name)) {
        found.push(relative(root, full).split(sep).join('/'))
      }
    }
  }
  return found
}

async function listMarkdown(root: string): Promise<{ files: string[]; truncated: boolean }> {
  const all = (await gitMarkdownFiles(root)) ?? (await walkMarkdownFiles(root))
  all.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
  return { files: all.slice(0, MAX_FILES), truncated: all.length > MAX_FILES }
}

let watcher: { root: string; handle: FSWatcher } | null = null
let debounce: ReturnType<typeof setTimeout> | undefined

/** Tells open panels when Markdown files appear, vanish or move under `root`. */
function watchRoot(orca: OrcaWorkerApi, root: string): void {
  if (watcher?.root === root) return
  watcher?.handle.close()
  watcher = null
  try {
    const handle = watch(root, { recursive: true }, (_event, filename) => {
      const name = filename?.toString().split(sep).join('/') ?? ''
      if (/(^|\/)(\.git|node_modules)(\/|$)/.test(name)) return
      // A file's own edits don't change the tree; a new, removed or renamed .md or folder might.
      if (name && !MARKDOWN.test(name) && /\.[^/]+$/.test(name)) return
      clearTimeout(debounce)
      debounce = setTimeout(() => orca.panels.post('md.changed', { root }), 400)
    })
    handle.on('error', () => {
      handle.close()
      if (watcher?.handle === handle) watcher = null
    })
    watcher = { root, handle }
  } catch (error) {
    orca.log(`Cannot watch ${root}: ${String(error)}`)
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('md.list', async (): Promise<MarkdownListing> => {
    const workspace = await focusedWorkspace(orca)
    if (!workspace) return { status: 'no-workspace' }
    if (workspace.hostId && workspace.hostId !== 'local') {
      return {
        status: 'unsupported',
        workspaceName: workspace.name,
        reason: 'Only workspaces on this computer can be listed for now.'
      }
    }
    const { files, truncated } = await listMarkdown(workspace.path)
    watchRoot(orca, workspace.path)
    return {
      status: 'ok',
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      root: workspace.path,
      files,
      truncated
    }
  })

  orca.panels.handle('md.open', async ({ workspaceId, path }) => {
    // Orca takes a path relative to the workspace root.
    await orca.host.call('editor.open', { workspaceId, path })
    return { opened: true }
  })
}

export function deactivate(): void {
  clearTimeout(debounce)
  watcher?.handle.close()
  watcher = null
}
