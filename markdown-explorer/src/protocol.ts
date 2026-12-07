// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
export {}

/** Git's view of a file, as Orca's explorer names it. */
export type GitFileStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' | 'copied'

export type MarkdownListing =
  | {
      status: 'ok'
      workspaceId: string
      root: string
      /** Paths relative to `root`, with `/` separators, sorted. */
      files: string[]
      truncated: boolean
      /** Changed Markdown files (relative paths), empty outside a Git repository. */
      statuses: Record<string, GitFileStatus>
    }
  | { status: 'no-workspace' }
  | { status: 'unsupported'; reason: string }

declare module 'orca' {
  interface PluginRequests {
    /** The Markdown files of the focused workspace. */
    'md.list': { output: MarkdownListing }
    /** Opens one of them (a path relative to the workspace root) in an editor tab. */
    'md.open': { input: { workspaceId: string; path: string }; output: { opened: boolean } }
  }
  interface PluginPanelEvents {
    /** A Markdown file was added, removed or renamed in the watched workspace. */
    'md.changed': { root: string }
  }
}
