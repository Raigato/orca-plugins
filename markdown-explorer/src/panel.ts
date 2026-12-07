// Orca's file explorer, Markdown files only. The rows, toolbar and filter field copy the markup and
// styles of Orca's own explorer (src/renderer/src/components/right-sidebar/file-explorer); the
// worker (src/worker.ts) lists and opens the files.
import type { MarkdownListing } from './protocol'
import { AUTO_EXPAND_LIMIT, STATUS_LABELS, allFolders, iconFor, visibleRows, type Row } from './explorer-model'
import { svg } from './icons'

const STYLE = `
:root {
  color-scheme: light dark;
  /* Orca's --git-decoration-* (main.css), light theme */
  --git-modified: #895503; --git-added: #587c0c; --git-deleted: #ad0707;
  --git-renamed: #007acc; --git-untracked: #007100; --git-copied: #007acc;
}
.dark {
  --git-modified: #e2c08d; --git-added: #81b88b; --git-deleted: #c74e39;
  --git-renamed: #73c991; --git-untracked: #73c991; --git-copied: #73c991;
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html, body { height: 100%; margin: 0; }
body {
  display: flex; flex-direction: column; overflow: hidden;
  font: 12px/16px var(--orca-font-sans, system-ui, sans-serif);
  color: var(--orca-foreground); background: var(--orca-background);
}
button { font: inherit; color: inherit; background: none; border: 0; margin: 0; cursor: default; }
.icon { width: 12px; height: 12px; flex-shrink: 0; }
.muted { color: var(--orca-muted-foreground); }

/* FileExplorerToolbar: flex h-7 items-center gap-1.5 px-2 */
.toolbar { display: flex; height: 28px; min-height: 28px; align-items: center; justify-content: flex-end; gap: 6px; padding: 0 8px; }
/* Button ghost icon-xs: size-6 rounded-md, text-muted-foreground hover:text-foreground */
.tool { display: inline-flex; width: 24px; height: 24px; align-items: center; justify-content: center; border-radius: 6px; color: var(--orca-muted-foreground); }
.tool:hover { color: var(--orca-foreground); background: var(--orca-accent); }
.dark .tool:hover { background: color-mix(in srgb, var(--orca-accent) 50%, transparent); }
.tool:focus-visible { outline: 1px solid var(--orca-ring); }
.tool[aria-disabled='true'] { opacity: .5; }
.spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* EXPLORER_QUERY_FIELD_CLASS */
.query-wrap { padding: 0 8px 4px; }
.query {
  display: flex; height: 28px; align-items: center; gap: 6px; padding: 0 4px 0 8px;
  border: 1px solid var(--orca-border); border-radius: 6px; background: var(--orca-background);
  transition: border-color .15s, box-shadow .15s, background-color .15s;
}
.query:hover { border-color: color-mix(in srgb, var(--orca-muted-foreground) 35%, transparent); }
.query:focus-within { border-color: var(--orca-ring); box-shadow: 0 0 0 1px color-mix(in srgb, var(--orca-ring) 40%, transparent); }
.dark .query { border-color: color-mix(in srgb, var(--orca-input) 70%, transparent); background: color-mix(in srgb, var(--orca-input) 30%, transparent); }
.dark .query:hover { border-color: var(--orca-input); }
.dark .query:focus-within { border-color: var(--orca-ring); }
.query .icon { color: color-mix(in srgb, var(--orca-muted-foreground) 80%, transparent); }
.query input { min-width: 0; flex: 1; border: 0; outline: none; background: transparent; font: inherit; font-size: 12px; color: var(--orca-foreground); }
.query input::placeholder { color: color-mix(in srgb, var(--orca-muted-foreground) 75%, transparent); }
.clear { display: inline-flex; width: 20px; height: 20px; align-items: center; justify-content: center; border-radius: 4px; color: var(--orca-muted-foreground); }
.clear:hover { color: var(--orca-foreground); background: var(--orca-accent); }

/* ScrollArea viewport: h-full min-h-0 py-2 */
.tree { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 0; outline: none; }

/* FileExplorerRow: flex w-full items-center gap-1 rounded-sm px-2 py-1 text-left text-xs */
.row {
  display: flex; width: 100%; align-items: center; gap: 4px; border-radius: 4px;
  padding: 4px 8px; text-align: left; font-size: 12px; line-height: 16px; transition: background-color .15s, color .15s;
}
.row:not([data-selected='true']):hover { background: var(--orca-accent); color: var(--orca-foreground); }
.row .icon { color: var(--orca-muted-foreground); }
.row .chevron { transition: transform .15s; }
.row[aria-expanded='true'] .chevron { transform: rotate(90deg); }
.row .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* main.css [data-file-explorer-row][data-selected='true'] */
.row[data-selected='true'] {
  background: color-mix(in srgb, var(--orca-foreground) 8%, var(--orca-accent));
  box-shadow: inset 0 0 0 1px var(--orca-border);
  color: var(--orca-accent-foreground);
}
.row[data-selected='true']:hover { background: color-mix(in srgb, var(--orca-foreground) 10%, var(--orca-accent)); }
.dark .row[data-selected='true'] { background: color-mix(in srgb, var(--orca-accent) 70%, transparent); }
.dark .row[data-selected='true']:hover { background: color-mix(in srgb, var(--orca-accent) 80%, transparent); }
/* ml-auto shrink-0 text-[10px] font-semibold tracking-wide mr-2 */
.git-label { margin-left: auto; margin-right: 8px; flex-shrink: 0; font-size: 10px; font-weight: 600; letter-spacing: .025em; }
.spacer { width: 12px; height: 12px; flex-shrink: 0; }

/* FileExplorer empty state: flex h-full items-center justify-center text-[11px] text-muted-foreground px-4 text-center */
.empty { display: flex; flex: 1; align-items: center; justify-content: center; padding: 0 16px; text-align: center; font-size: 11px; color: var(--orca-muted-foreground); }
.status { padding: 4px 8px; font-size: 12px; color: var(--orca-muted-foreground); }
.status.error { color: var(--orca-destructive); }
`

const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const state = {
  listing: null as MarkdownListing | null,
  loadError: null as string | null,
  openError: null as string | null,
  refreshing: false,
  query: '',
  /** Open folders, per workspace root; absent until the person opens or closes one there. */
  expanded: new Map<string, Set<string>>(),
  selected: new Map<string, string>(),
  rows: [] as Row[]
}

let requestSeq = 0

async function refresh(): Promise<void> {
  const seq = ++requestSeq
  state.refreshing = true
  render()
  try {
    const answer = await orca.plugin.request('md.list')
    if (seq !== requestSeq) return
    state.listing = answer
    state.loadError = null
  } catch (error) {
    if (seq !== requestSeq) return
    state.loadError = error instanceof Error ? error.message : String(error)
  } finally {
    if (seq === requestSeq) {
      state.refreshing = false
      render()
    }
  }
}

async function openFile(workspaceId: string, path: string): Promise<void> {
  try {
    await orca.plugin.request('md.open', { workspaceId, path })
    state.openError = null
  } catch (error) {
    state.openError = error instanceof Error ? error.message : String(error)
  }
  render()
}

function okListing() {
  return state.listing?.status === 'ok' ? state.listing : null
}

/** This workspace's open folders, starting with every folder when the tree is small. */
function expandedSet(): Set<string> {
  const data = okListing()!
  let set = state.expanded.get(data.root)
  if (!set) {
    set = new Set(data.files.length <= AUTO_EXPAND_LIMIT ? allFolders(data.files) : [])
    state.expanded.set(data.root, set)
  }
  return set
}

function setExpanded(path: string, open: boolean): void {
  const set = expandedSet()
  if (open) set.add(path)
  else set.delete(path)
  render()
}

function select(row: Row, { open = false, focus = false } = {}): void {
  const data = okListing()
  if (!data) return
  state.selected.set(data.root, row.path)
  if (!row.isDirectory && open) void openFile(data.workspaceId, row.path)
  render()
  if (focus) treeEl.querySelector<HTMLElement>('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' })
}

// ---- DOM ----

const styleEl = document.createElement('style')
styleEl.textContent = STYLE
document.head.append(styleEl)

document.body.innerHTML = `
  <div class="toolbar">
    <button class="tool" id="collapse" type="button" title="Collapse All" aria-label="Collapse All">${svg('list-collapse')}</button>
    <button class="tool" id="refresh" type="button" title="Refresh Explorer" aria-label="Refresh Explorer"></button>
  </div>
  <div class="query-wrap">
    <div class="query">
      ${svg('search')}
      <input id="filter" type="text" placeholder="Filter Markdown files" aria-label="Filter Markdown files" spellcheck="false" />
      <button class="clear" id="clear" type="button" title="Clear filter" aria-label="Clear filter" hidden>${svg('x')}</button>
    </div>
  </div>
  <div id="status"></div>
  <div class="tree" id="tree" role="tree" aria-label="Markdown files" tabindex="0"></div>
  <div class="empty" id="empty" hidden></div>
`

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const collapseBtn = $<HTMLButtonElement>('collapse')
const refreshBtn = $<HTMLButtonElement>('refresh')
const filterEl = $<HTMLInputElement>('filter')
const clearBtn = $<HTMLButtonElement>('clear')
const statusEl = $<HTMLDivElement>('status')
const treeEl = $<HTMLDivElement>('tree')
const emptyEl = $<HTMLDivElement>('empty')
const queryWrap = document.querySelector<HTMLElement>('.query-wrap')!
const toolbar = document.querySelector<HTMLElement>('.toolbar')!

function rowHtml(row: Row, selected: boolean): string {
  const attrs = `class="row" role="treeitem" data-path="${esc(row.path)}" aria-level="${row.depth + 1}"${
    selected ? ' data-selected="true" aria-selected="true"' : ''
  }${row.isDirectory ? ` aria-expanded="${row.expanded}"` : ''} style="padding-left:${row.depth * 16 + 8}px" title="${esc(row.path)}"`
  const lead = row.isDirectory
    ? svg('chevron-right', 'icon chevron') + svg(row.expanded ? 'folder-open' : 'folder')
    : '<span class="spacer"></span>' + svg(iconFor(row.path))
  // As in Orca: a changed row's name and letter take the status color, over the selection color.
  const color = row.status ? ` style="color:var(--git-${row.status})"` : ''
  const label = row.status ? `<span class="git-label"${color}>${STATUS_LABELS[row.status]}</span>` : ''
  return `<button type="button" tabindex="-1" ${attrs}>${lead}<span class="name"${color}>${esc(row.name)}</span>${label}</button>`
}

function showEmpty(text: string): void {
  toolbar.hidden = queryWrap.hidden = treeEl.hidden = true
  emptyEl.hidden = false
  emptyEl.textContent = text
}

function render(): void {
  refreshBtn.innerHTML = state.refreshing ? svg('loader-circle', 'icon spin') : svg('refresh-cw')
  refreshBtn.setAttribute('aria-disabled', String(state.refreshing))
  clearBtn.hidden = state.query === ''
  statusEl.className = 'status error'
  statusEl.textContent = state.openError ?? (state.listing ? (state.loadError ?? '') : '')
  statusEl.hidden = statusEl.textContent === ''

  const data = state.listing
  if (!data) {
    if (state.loadError) return showEmpty(`Could not list Markdown files: ${state.loadError}`)
    return showEmpty('Looking for Markdown files…')
  }
  if (data.status === 'no-workspace') return showEmpty('Select a workspace to browse Markdown files')
  if (data.status === 'unsupported') return showEmpty(data.reason)

  const query = state.query
  state.rows = visibleRows(data.files, expandedSet(), query, data.statuses)
  const selected = state.selected.get(data.root)
  collapseBtn.setAttribute('aria-disabled', String(query !== '' || expandedSet().size === 0))

  toolbar.hidden = queryWrap.hidden = false
  if (state.rows.length === 0) {
    treeEl.hidden = true
    emptyEl.hidden = false
    emptyEl.textContent = query ? `No Markdown file matches “${query}”` : 'This workspace has no Markdown files'
    return
  }
  emptyEl.hidden = true
  treeEl.hidden = false
  let html = state.rows.map((row) => rowHtml(row, row.path === selected)).join('')
  if (data.truncated) html += `<div class="status">Showing the first ${data.files.length} files.</div>`
  treeEl.innerHTML = html
}

// ---- Events ----

collapseBtn.addEventListener('click', () => {
  if (!okListing() || state.query) return
  expandedSet().clear()
  render()
})
refreshBtn.addEventListener('click', () => {
  if (!state.refreshing) void refresh()
})
filterEl.addEventListener('input', () => {
  state.query = filterEl.value
  render()
})
filterEl.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && filterEl.value) {
    event.preventDefault()
    filterEl.value = state.query = ''
    render()
  } else if (event.key === 'ArrowDown' && state.rows.length > 0) {
    event.preventDefault()
    treeEl.focus()
    const data = okListing()
    if (data && !state.selected.has(data.root)) select(state.rows[0], { focus: true })
  }
})
clearBtn.addEventListener('click', () => {
  filterEl.value = state.query = ''
  filterEl.focus()
  render()
})

const rowAt = (target: EventTarget | null) => {
  const path = (target as HTMLElement | null)?.closest<HTMLElement>('.row')?.dataset.path
  return path === undefined ? undefined : state.rows.find((r) => r.path === path)
}

treeEl.addEventListener('click', (event) => {
  const row = rowAt(event.target)
  if (!row) return
  treeEl.focus()
  // As in Orca's explorer: a click toggles a folder and opens a file.
  if (row.isDirectory && !state.query) expandedSet()[row.expanded ? 'delete' : 'add'](row.path)
  select(row, { open: true })
})

treeEl.addEventListener('keydown', (event) => {
  const data = okListing()
  if (!data || state.rows.length === 0) return
  const current = state.rows.findIndex((r) => r.path === state.selected.get(data.root))
  const row = state.rows[current]
  const move = (index: number) => select(state.rows[Math.max(0, Math.min(state.rows.length - 1, index))], { focus: true })
  switch (event.key) {
    case 'ArrowDown':
      move(current + 1)
      break
    case 'ArrowUp':
      move(current < 0 ? 0 : current - 1)
      break
    case 'Home':
      move(0)
      break
    case 'End':
      move(state.rows.length - 1)
      break
    case 'ArrowRight':
      if (!row?.isDirectory) return
      if (!row.expanded && !state.query) setExpanded(row.path, true)
      else move(current + 1)
      break
    case 'ArrowLeft':
      if (!row) return
      if (row.isDirectory && row.expanded && !state.query) setExpanded(row.path, false)
      else if (row.parent) move(state.rows.findIndex((r) => r.path === row.parent))
      break
    case 'Enter':
    case ' ':
      if (!row) return
      if (row.isDirectory) {
        if (!state.query) setExpanded(row.path, !row.expanded)
      } else void openFile(data.workspaceId, row.path)
      break
    default:
      return
  }
  event.preventDefault()
})

let lastWorkspace: string | undefined
// Fires on focus and terminal changes too: only a new workspace matters.
orca.on('workspace.changed', ({ context }) => {
  const key = context ? `${context.workspaceId ?? ''}|${context.displayName}|${context.branch}` : ''
  if (key === lastWorkspace) return
  lastWorkspace = key
  void refresh()
})
orca.plugin.on('md.changed', () => void refresh())

render()
void refresh()
