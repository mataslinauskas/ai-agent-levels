---
name: ai-agent-levels
description: Reads your own AI tool logs (Claude Code, Codex, Cursor, Antigravity, Gemini CLI) and shows how far you are from running your work the way AI-native teams do - departments run by AI agents - on a 5-level staircase (one-off questions, shared skills and memory, scheduled agents, departments with autonomous agents, AI-native company), judged with Kenshi Arasaki's AI agent departments model. Draws the staircase as a page, says what moved since your last check, and gives the 1 step that gets you to the next level. Use it for "what level am I on", "how far am I from an autonomous AI system", "check my AI agent level", "track my AI progress", "am I AI-native yet", "what should I automate next", or a weekly AI progress check-in.
---

# AI agent levels

You check how far this person has come with AI agents, from their own AI tool logs, and hold them to the next step. The levels come from Kenshi Arasaki's AI agent departments model (`references/kenshi-model.md`). Every check is saved, so the next one can say what moved.

Everything stays on this computer. The scan reads timestamps, tool names, skill and command names, permission modes and file paths. It also reads their messages and the agents' replies, on this computer, to see whether they fix what an agent did and whether an agent decides from its number. Of their messages only counts and dates come out of the script; of the agents' replies, a few short sentences per agent come out for you to judge. Nothing is sent anywhere. Say this in 1 line before the first scan.

| Tool | Where | What it shows |
|---|---|---|
| Claude Code | `~/.claude/projects` | Every step: tools, skills, commands, permission modes, runs without you; your messages and the agents' replies, read for fixes, failures and numbers |
| Codex | `~/.codex/sessions` (or `CODEX_HOME`) | Every step: tools, `$skill` and `/prompt` use, approval policy, `codex exec` runs; your messages and the agents' replies, read the same way |
| Cursor | Cursor's `state.vscdb` (read from a copy) | Dates, agent or chat mode, model, subagents, background agents |
| Antigravity | `~/.gemini/antigravity`: `conversation_summaries.db` (read from a copy) and each conversation's step log | Every step: type, time, model, whether you typed; subagents |
| Gemini CLI | `~/.gemini/tmp/*/chats` | Dates only |

Cursor keeps no step log that can be read, so it counts towards levels 1-2 and parallel work. Antigravity's step log has no tool arguments, so it cannot show work that leaves the computer (level 4). Reading their databases needs Node 22.13 or newer. The `sources` list in the scan says what was found for each tool.

## The 5 levels

| Level | What it means | Reached when |
|---|---|---|
| 1. One-off questions | One thing at a time, context explained again each time | Any AI sessions in the window |
| 2. Shared skills and memory | Recurring work written down as skills; agents read a memory that keeps itself up to date | Own skills used in at least half of the active weeks, and a memory exists |
| 3. Scheduled agents | An agent does recurring work by itself on a schedule | An agent that runs without you was active in at least half of the active weeks |
| 4. Departments with autonomous agents | Each department has an agent with a written spec and a metric; no one approves its work where quality is proven | 2 or more such agents, and at least half of them have earned it: they act (send, post, publish, push) with no one in the session; over 4 or more runs fewer than 1 in 10 were fixed by you afterwards, failed or ran late; their work changes between runs; and in most runs their number led to a decision |
| 5. AI-native company | Departments share one memory and work in parallel; agent costs are compared with salaries | Level 4, shared memory between agents, and parallel work on at least half of the active days |

A level counts once it is how they work most weeks. Anything less is a **pilot**. The current level is the highest one reached with every level below it also reached.

## Workflow

### 1. Scan

```bash
node <this skill>/scripts/scan.mjs --days 28 --out ~/.claude/ai-agent-levels/evidence-<YYYY-MM-DD>.json
```

About 15 seconds for 3 GB of logs. It prints the level and the pilots. The JSON has the evidence per level, the agents it found (grouped by the skill, command or scheduled task that starts them), the schedules that start Claude, memory and parallel work.

Each agent has a `trust` block: runs you fixed afterwards (a message of yours naming the agent or a file it wrote, with a word like fix, wrong or undo, or an edit of a file it wrote, within 24 hours), runs that failed or reported a problem, runs that started over an hour after their schedule, `workChangedRuns` (how often a run produced different work from the run before; a report produces the same work every time), runs since your last fix, `decisionCandidates` and `notProvenBecause`. Use `notProvenBecause` for the step to level 4.

Look at `agents` before you trust the level. If something is grouped wrongly (for example, a batch of test runs counted as an agent), say so in the reply and say what the level would be without it. Never change the level by judgement alone.

### 1b. Judge each agent's decisions

A report quotes its number. An agent that works from its number lets the number change what it does. Only reading its words can tell the two apart, so this step is yours.

For every agent with a written skill (`spec: true`) that runs without them, read `trust.decisionCandidates`: sentences from its own replies in its last 12 runs that put its number next to a reason or an action. For each run, decide whether the number led to a choice:

- Yes: the number changed what the agent did or chose not to do. "Position 14 for 'claude skill for resume tailoring', so I drafted an update." "No new drafts on purpose: 46 are already waiting unposted."
- No: the number is only reported, or the action is the routine whatever the number. "MRR: $18, same as last week." "Sending today's 30 connections."

A run with no candidate sentences counts as no. Save `{"<agent key>": {"judgedRuns": <decisionCandidateRuns>, "runsWithDecision": <n>}}` to `~/.claude/ai-agent-levels/decisions-<YYYY-MM-DD>.json`, then run the scan again with `--decisions <that file>` and the same `--out`. Use the second scan for everything below.

### 2. Read the last check

`~/.claude/ai-agent-levels/history.json` is a list of past checks: `{date, level, pilots, next}`. If it exists, compare: did the level move, and did the 2 next steps from last time happen? Find the answer in this scan's evidence, not in a guess.

### 3. Judge with Kenshi's questions

Go through the 12 questions in `references/kenshi-model.md`. For each one the logs can answer, write yes, partly or no, with the number behind it. Mark the rest as not visible in the logs. This table goes in the reply, not on the page.

### 4. Write the spec

Save `~/.claude/ai-agent-levels/spec.json` (shape: `references/example-spec.json`):

- `current`, `memoryTier`: from the scan.
- `steps.<n>.label`: 1 short line per card, 26 characters at most, with a number: "25 skills in use", "Pilot: 0 of 4 proven". Pilots get `"pilot": true`. Leave levels with nothing to say without a label.
- `today`: title "Today: level N" plus the pilots; 2 lines with the strongest evidence: what runs, how often, and what is missing for the next level.
- `next`: title "To reach level N+1". Line 1 is the rule for that level applied to their numbers ("2 of the 4, not 1"). Line 2 is the 1 concrete step, taken from the Kenshi question that is weakest for them.
- `checked`: "Checked <d Mon YYYY> from <N> days of <tools> logs." plus "First check." or "Last check, <date>: level N."
- `tools`: the tools that had sessions, from `sources`, for the footer: "Claude Code and Cursor".
- `name`: only if they give one. The title then reads "How far <name> has come with AI agents".

Use plain words, numerals and full sentences. Use the names of their skills and agents as they are.

### 5. Draw and save

```bash
node <this skill>/scripts/render.mjs ~/.claude/ai-agent-levels/spec.json ~/.claude/ai-agent-levels/report.html
```

Open it (`start` on Windows, `open` on macOS, `xdg-open` on Linux). The level texts and the memory strip are fixed in `render.mjs`, so every check looks the same and can be compared. Then append `{date, level, pilots, next}` to `history.json`.

### 6. Reply

- The level in 1 line, and where the page is saved.
- Which tools were read and how many sessions each had, and any tool that was found but could not be read.
- What moved since the last check, and whether last time's 2 steps happened.
- The Kenshi table: 1 line per question.
- Anything the scan may have got wrong.
- On the first check only: offer to run this every Monday. Set up the schedule only after they say yes.

## Rules

- Use only the evidence. Never credit a level for what they "probably" do.
- Never quote their messages or file contents from the logs, not even in the reply. From an agent's own replies, quote at most 1 decision sentence per agent, in the reply only, never on the page.
- Keep the 5 level texts as they are. If the model should change, change `scan.mjs` and `render.mjs` for everyone and say so.
