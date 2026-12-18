# orca-plugins

Plugins for [Orca](https://github.com/stablyai/orca).

| Plugin | What it does |
| --- | --- |
| [`markdown-explorer`](./markdown-explorer) | A second file explorer tab (book icon) that only shows the Markdown files of the focused workspace, with special icons for README, CLAUDE.md, AGENTS.md and friends. |
| [`xqc-mode`](./xqc-mode) | xQc mode: a `swarm-it` skill that splits a prompt into as many tasks as the computer can run as parallel sub-agents, runs them, and reports. |

## Install

```sh
git clone https://github.com/Raigato/orca-plugins
orca plugin install ./orca-plugins/markdown-explorer
orca plugin install ./orca-plugins/xqc-mode
```
