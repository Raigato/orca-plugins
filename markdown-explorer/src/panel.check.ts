// `orca plugin check` / `orca plugin shot --scenario` render the panel against these.
import { defineCheck } from 'orca/testing'
import type { MarkdownListing } from './protocol'

const listing = (files: string[]): MarkdownListing => ({
  status: 'ok',
  workspaceId: 'ws',
  workspaceName: 'demo',
  root: '/demo',
  files,
  truncated: false
})

export default defineCheck({
  empty: { requests: { 'md.list': () => ({ status: 'no-workspace' }) } },
  icons: {
    requests: {
      'md.list': () =>
        listing([
          '.claude/agents/reviewer.md',
          '.claude/commands/ship.md',
          '.claude/skills/demo/SKILL.md',
          'docs/intro.md',
          'AGENTS.md',
          'CHANGELOG.md',
          'CLAUDE.md',
          'CODE_OF_CONDUCT.md',
          'CONTRIBUTING.md',
          'GEMINI.md',
          'LICENSE.md',
          'README.md',
          'SECURITY.md',
          'TODO.md'
        ])
    }
  }
})
