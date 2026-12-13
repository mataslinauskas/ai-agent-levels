# Kenshi Arasaki's AI agent departments model

The 12 questions Kenshi Arasaki asks of a company run by AI agent departments, as a mental model generated with Unpack (useunpack.com). Use them to judge the scan, write "today" and pick the next step. The level itself comes from the scan's rules, so it stays comparable from one check to the next.

## The 12 questions

1. **Is the business built on a real edge the agents can amplify?** Good means a founder with deep domain expertise, taste and a strong opinion on where to win, aimed at an underserved audience they understand intimately and a product AI newly makes possible (not possible 12 months ago). Agents handle micro-optimization and execution; humans supply the creative spark. "Make me a million dollars" is not a plan.

2. **Is each department a narrow, vertical agent with a clear job?** Good means one mission, concrete tasks, named data sources and tools, decision rules, guardrails, schedules and success metrics, written as a spec (identity, responsibilities, scope, tools, guardrails, loops, metrics, self-improvement). Departments such as support, creative ops, SEO or LLM monitoring overlap as little as possible. Use an interview-style "new agent" flow to extract the spec when you don't know exactly what you want.

3. **Does every department have the core primitives?** Good means skills, memory, a self-improvement loop, a configurable model per department (pick the model best at the task, e.g. writing), and scheduled jobs for repeatable loops. Keep it lightweight: a basic structure plus a coding agent can build it in about half a day.

4. **Is memory simple, structured and searchable?** Good means markdown files in git in three categories: facts loaded every run, a logbook of what was done (history and state), and lessons and rules from past mistakes. A small embedding model indexes them in a database so each task retrieves only relevant memory and context stays small. Without memory the agents can't compound or avoid hallucination. Strip back framework complexity as models improve.

5. **Is feedback given as principles rather than patches?** Good means explaining why an output is wrong and which higher-level principles matter, as you would manage an employee, instead of dictating fixes. Expect poor output at first, passable around the 6th iteration and better than a human in narrow tasks around the 20th. Don't abandon the effort early.

6. **Is autonomy matched to earned trust, department by department?** Good means starting semi-autonomous with human gates on every step (ideas, scripts, assets, final output), then removing gates as quality proves out. Plot each department on a trust-versus-autonomy axis. Keep human approval where it publishes externally or spends money, and raise spending limits only gradually.

7. **Do humans interact with agents like coworkers, with tight context?** Good means a chat tool such as Slack with one channel per department and one thread per task. Founders act as creative directors who assign work, review and approve. A dispatcher polls for messages and hands tasks to free workers.

8. **Is the infrastructure always-on, parallel and reproducible?** Good means cloud workers instead of laptops, so agents run overnight and several people can give input. Each worker is identical through a setup script in git, each task gets its own git worktree for parallel work, and capacity can scale to hundreds of agents. Render is easy to start with; AWS gives more control.

9. **Do departments share a company brain, and are conflicts resolved?** Good means shared cloud memory so departments (e.g. marketing, support, creative ops) learn from each other. When they disagree because of different sources, a human designates the authoritative source of truth.

10. **Does the ROI justify the model and compute spend?** Good means comparing running costs to the human-equivalent headcount (e.g. about $1,700 a day for the output of roughly 60 employees) and matching spend to revenue. Start cheaper, for example with a subscription plan, and move to frontier APIs as volume grows.

11. **Is distribution treated as a first-class department with human taste on top?** Good means paid acquisition with clear ROAS evaluation and heavy creative volume (thousands of ad variants a month). Seed it with competitor and adjacent-niche ads from ad libraries, classic marketing books and expert content. Add a panel of AI judges modeled on the target customer to rate output, then test, give feedback and iterate.

12. **Is the build kept simple?** Good means pointing a coding agent at the structure and at open-source repos for inspiration (e.g. a memory repo), then repeatedly asking it to make the design simpler and better to counter scope creep. Non-technical founders can do this too.

## What the logs can show for each question

| # | Question | Level it belongs to | Where to look in the scan |
|---|---|---|---|
| 1 | A real edge the agents amplify | none | Not in the logs. Leave it out unless the person tells you. |
| 2 | Each department a narrow agent with a clear job | 4 | `agents`: one key per job, `spec` (a written skill), `specHasMetric`, `trust.workChangedRuns` (a report does the same work every run) and `trust.decisions` (runs where its number led to a decision, judged in step 1b) |
| 3 | The core primitives: skills, memory, self-improvement, model per department, schedules | 2-3 | `skills.used`, `memory.sessionsThatUpdatedMemory`, `agents[].models`, `schedules` |
| 4 | Memory simple, structured and searchable | 2, memory strip | `memory.tier`: 1 = markdown notes, 2 = a searchable memory server in use |
| 5 | Feedback as principles, not patches | none | Not in the logs. |
| 6 | Autonomy matched to earned trust | 3-4 | `agents[].outwardActions` (work that leaves the computer with no one in the session) against `agents[].trust`: runs you fixed afterwards, failed runs, and runs since your last fix (Kenshi: passable around the 6th, better than a person around the 20th) |
| 7 | Humans and agents talk like coworkers | 4 | `agents[].outward` keys that post to Slack or another chat |
| 8 | Always-on, parallel, reproducible infrastructure | 3, 5 | `schedules` (cloud or GitHub Actions beat a laptop), `trust.lateRuns` (a laptop that was closed runs late), `parallel` |
| 9 | A shared company brain | 5 | `parallel.sharedMemoryBetweenAgents` |
| 10 | ROI against human headcount | 5 | Not in the logs. Ask only if they want level 5. |
| 11 | Distribution as its own department | 4 | An agent whose skill is about growth, ads, SEO, outreach or content |
| 12 | The build kept simple | none | Not in the logs. |

<!-- Generated with Unpack (useunpack.com/generate) -->
