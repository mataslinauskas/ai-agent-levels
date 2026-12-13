# AI agent levels

A Claude skill that reads your AI tool logs and shows how far you are from running your work with AI agent departments. It places you on 1 of 5 levels, draws the staircase, and gives you 1 step to the next level. Run it again a week later and it tells you whether you took that step.

![A sample result: level 2, with a pilot at level 3](levels.png)

## Install

```
git clone https://github.com/mataslinauskas/ai-agent-levels ~/.claude/skills/ai-agent-levels
```

Then ask Claude Code "what level am I on?". Any other agent that reads `SKILL.md` files works too: put the folder where it looks for skills.

It needs Node 18 or newer. Reading Cursor and Antigravity needs Node 22.13 or newer.

## What it reads

Everything stays on your computer. The scan reads timestamps, tool names, skill and command names, permission modes and file paths. It also reads your messages and the agents' replies, on your computer, to see whether you fix what an agent did and whether an agent decides from its number. Of your messages only counts and dates come out of the script. Of the agents' replies, a few sentences where an agent puts its number next to an action come out, and Claude judges whether the number led to a decision or was only reported. The script sends nothing anywhere.

| Tool | What the scan can see |
|---|---|
| Claude Code | Every step: tools, skills, commands, permission modes, runs without you, and whether you fixed what an agent did |
| Codex | Every step: tools, skills and prompts, approval policy, `codex exec` runs, and whether you fixed what an agent did |
| Antigravity | Every step: type, time, model, whether you typed |
| Cursor | Dates, agent or chat mode, model, subagents, background agents |
| Gemini CLI | Dates only |

It also looks for schedules that start an agent: Windows Task Scheduler, cron, launchd, Claude app scheduled tasks and GitHub Actions.

## The 5 levels

| Level | What it means | Reached when |
|---|---|---|
| 1. One-off questions | One thing at a time, with the context explained again each time | You use AI at all |
| 2. Shared skills and memory | Recurring work is written down as skills, and agents read a memory that keeps itself up to date | Your own skills are used in at least half of your active weeks, and a memory exists |
| 3. Scheduled agents | An agent does recurring work by itself on a schedule | An agent that runs without you is active in at least half of your weeks |
| 4. Departments with autonomous agents | Each department has an agent with a written spec and a metric, and no one approves its work where quality is proven | 2 or more such agents, and at least half of them have earned it: they act (send, post, publish, push) with no one in the session; over 4 or more runs fewer than 1 in 10 were fixed by you afterwards, failed or ran late; their work changes between runs; and in most runs their number led to a decision |
| 5. AI-native company | Departments share one memory and work in parallel | Level 4, shared memory between agents, and parallel work on at least half of your active days |

A level counts once it is how you work most weeks. Anything less is a pilot. The rules are in `scripts/scan.mjs`, so you can check them or argue with them.

## Where the levels come from

The levels and the 12 questions behind them come from Kenshi Arasaki's AI agent departments model. Kenshi is a co-founder of heyyyy, a 3-person team that runs its departments with AI agents. I turned [his interview](https://www.youtube.com/watch?v=oYPrhYiPaMY) into a checklist with [Unpack](https://useunpack.com), a tool I'm building that turns a video or article into a skill like this one.
