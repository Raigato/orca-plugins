# xQc mode

Go fast: hand a big prompt to a swarm of sub-agents.

For now the plugin adds one agent skill, **`swarm-it`**
([`skills/swarm-it/SKILL.md`](./skills/swarm-it/SKILL.md)). It never runs on its own: the agent
can't pick it up by itself, you start it explicitly with `/swarm-it <prompt>`. It then:

1. **Sizes the swarm** — reads the CPU count and free memory and picks how many sub-agents this
   computer can run at once (`min(cpus - 1, free GB, 16)`, or 4 if it can't tell).
2. **Splits the prompt** into that many independent, self-contained tasks (fewer if the work
   doesn't split that far; waves if there's more).
3. **Dispatches** every task of a wave to its own sub-agent in parallel.
4. **Reports** one merged summary: per-task status, files changed, conflicts and open issues.

## Layout

| File                         | Role                                   |
| ---------------------------- | -------------------------------------- |
| `orca-plugin.json`           | Manifest: contributes the `swarm-it` skill |
| `skills/swarm-it/SKILL.md`   | The skill the agent follows            |

## Develop

```sh
orca plugin validate . --json
orca plugin dev watch . --check --json
```

Install with `orca plugin install ./xqc-mode`.
