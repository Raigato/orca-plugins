# Markdown Explorer

A second file explorer for Orca's right sidebar (book icon) that only shows the Markdown files
(`.md`, `.markdown`) of the focused workspace. Click a file to open it in an editor tab.

- Folder tree, with single-folder chains folded (`docs/guides`) like the built-in explorer.
- Filter box that matches anywhere in the path.
- In a Git repository it lists what `git ls-files` sees (tracked + untracked, `.gitignore` respected);
  elsewhere it walks the folder, skipping `node_modules`, `.git`, `dist`, `build` and friends.
- Refreshes when you switch workspace and when Markdown files are added, removed or renamed.
- Only workspaces on this computer for now (SSH / remote runtimes show a notice).

## Layout

| File               | Role                                                                    |
| ------------------ | ----------------------------------------------------------------------- |
| `orca-plugin.json` | Manifest: one components panel, `workspace:read` + `workspace:write`    |
| `src/panel.tsx`    | The sidebar panel (Tree, filter, refresh)                               |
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
