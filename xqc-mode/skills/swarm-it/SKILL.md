---
name: swarm-it
description: Fan a prompt out to a swarm of parallel sub-agents. Measures how many sub-agents this computer can run at once, splits the prompt into that many independent tasks, dispatches them all in parallel, then merges their results into one report.
disable-model-invocation: true
argument-hint: <prompt to swarm>
---

# Swarm it

Only run when the user invokes `/swarm-it` explicitly. The prompt to swarm is: $ARGUMENTS

Take that prompt (or, if it is empty, the user's latest request), split it into independent tasks, run each task in its own sub-agent at the
same time, and report back. Sizing the swarm comes first: never start more sub-agents than this
computer can run at once.

## 1. Size the swarm

Run one command to read the logical CPU count and the available memory:

```sh
# Linux
echo "cpus=$(nproc) mem_avail_gb=$(awk '/MemAvailable/ {printf "%d", $2/1048576}' /proc/meminfo)"
# macOS
echo "cpus=$(sysctl -n hw.logicalcpu) mem_avail_gb=$(( $(vm_stat | awk '/Pages (free|inactive)/ {gsub(/\./,"",$3); s+=$3} END {print s}') * $(pagesize) / 1073741824 ))"
# Windows (PowerShell)
"cpus=$env:NUMBER_OF_PROCESSORS mem_avail_gb=$([math]::Floor((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory/1MB))"
```

Then compute the number of slots:

```
cpu_slots = max(1, cpus - 1)          # keep one core for the main session and the editor
mem_slots = max(1, mem_avail_gb / 1)  # budget about 1 GB per sub-agent
slots     = min(cpu_slots, mem_slots, 16)
```

If the command fails, use `slots = 4`. Tell the user the number in one line, for example
`Swarm size: 7 (8 CPUs, 21 GB free)`.

## 2. Split the prompt

Break the prompt into tasks that can run **without talking to each other**:

- Aim for exactly `slots` tasks. Use fewer when the work does not split that far: never invent
  filler tasks, and never split one file's edits across two agents (they would overwrite each
  other).
- If there are more natural tasks than slots, group them so the count equals `slots`, or run them
  in waves of `slots` each.
- Good split axes: one task per file, module, package, directory, test suite, bug, research
  question, or point of view.
- Anything that must happen first (shared setup, a common interface) or last (integration,
  a final build) stays with you, in the main session, before or after the swarm.

Write each task as a self-contained brief, because a sub-agent starts with none of your context:

1. **Goal** — what to produce, in one or two sentences.
2. **Scope** — the files, folders or questions it owns, and what it must not touch.
3. **Context** — facts from the conversation it needs (paths, decisions, constraints).
4. **Done when** — how it knows it is finished (tests pass, question answered, …).
5. **Report** — what to send back: a short summary, files changed, open issues, and anything
   that failed, stated plainly.

Show the user the task list as a numbered table (task, scope) before dispatching.

## 3. Dispatch

Start **all** tasks of a wave **in a single message**, one sub-agent call per task, so they run
in parallel. Use the general-purpose agent type unless a more specific one fits (for example a
read-only explorer for pure research). Wait for the whole wave before starting the next.

If a sub-agent fails or returns nothing useful, retry it once with a clearer brief; after that,
report it as failed rather than hiding it.

## 4. Report

When every task is back, give the user one merged report:

- **Summary** — what the swarm did, in a few sentences.
- **Per task** — a table: task, status (done / partial / failed), key result.
- **Changes** — files touched, merged into one list, with any conflicts between agents called out.
- **Open issues** — failures, contradictions between agents, and follow-ups.

Check the combined result yourself before reporting it done: if agents edited code, run the build
or tests once on the whole thing. Report what actually happened, including failures.
