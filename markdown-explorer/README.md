# Markdown Explorer

A second file explorer for Orca's right sidebar (book icon) that only shows the Markdown files
(`.md`, `.markdown`) of the focused workspace. Click a file to open it in an editor tab.

- Looks and behaves like Orca's own explorer: same rows, chevrons, Lucide icons, selection style
  and toolbar (Collapse All, Refresh), with arrow-key navigation. Well-known files (README,
  CLAUDE/AGENTS, SKILL, CHANGELOG, `.claude/commands`, …) keep their own icons; CLAUDE.md shows the
  Claude logo.
- Filter box that matches anywhere in the path.
- In a Git repository it lists what `git ls-files` sees (tracked + untracked, `.gitignore` respected);
  elsewhere it walks the folder, skipping `node_modules`, `.git`, `dist`, `build` and friends.
- Git colors, as in Orca's explorer: a changed file shows its status letter (M, A, U, R, C) in
  the theme's Git color, and each folder takes the strongest status among the files inside it.
- Refreshes when you switch workspace, when a Markdown file is added, removed, renamed or edited,
  and when you stage, commit or check out.
- Only workspaces on this computer for now (SSH / remote runtimes show a notice).

## Layout

| File               | Role                                                                    |
| ------------------ | ----------------------------------------------------------------------- |
| `orca-plugin.json` | Manifest: one HTML panel, `workspace:read` + `workspace:write`          |
| `src/panel.ts`     | The sidebar panel: markup and styles copied from Orca's file explorer   |
| `src/explorer-model.ts` | Tree rows, filtering and file icons (tested in Node)               |
| `src/icons.ts`     | The Lucide icons the panel draws (ISC)                                  |
| `src/worker.ts`    | Node worker: lists Markdown files, watches the folder, opens files      |
| `src/protocol.ts`  | Typed panel ↔ worker requests (`md.list`, `md.open`) and `md.changed`   |

## Develop

```sh
npm install                 # TypeScript + Node typings, for type-checking only
npm run typecheck
orca plugin test . --json
orca plugin validate . --json
orca plugin dev watch . --check --json   # loads it into Orca; asks for approval once
```

Install it for good with `orca plugin install ./markdown-explorer` (it runs code, so Orca asks you
to approve `workspace:read` and `workspace:write`).
