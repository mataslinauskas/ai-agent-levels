#!/usr/bin/env node
// scan.mjs - reads this computer's AI tool logs (Claude Code, Codex, Cursor, Antigravity,
// Gemini CLI) and prints the evidence for the 5 AI agent levels as JSON.
// It reads timestamps, tool names, skill and command names, permission modes and file
// paths. It also reads your messages and the agents' replies, on this computer only, to
// count how often you fix what an agent did and whether an agent works from its number.
// It never prints message text or file contents, only counts and dates, and it sends
// nothing anywhere.
// Usage: node scan.mjs [--days 28] [--out evidence.json]

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const DAYS = Math.max(7, Number(opt('--days', 28)) || 28);
const OUT = opt('--out', null);
const DECISIONS = opt('--decisions', null);
const HOME = os.homedir();
const CLAUDE = process.env.CLAUDE_CONFIG_DIR || path.join(HOME, '.claude');
const PROJECTS = path.join(CLAUDE, 'projects');
const CODEX = process.env.CODEX_HOME || [path.join(HOME, '.codex'), process.env.APPDATA && path.join(process.env.APPDATA, 'codex')].find((p) => p && fs.existsSync(p)) || path.join(HOME, '.codex');
const NOW = Date.now();
const SINCE = (() => { const d = new Date(NOW - (DAYS - 1) * 864e5); d.setHours(0, 0, 0, 0); return d.getTime(); })();
const WEEKS = Math.ceil(DAYS / 7);
const weekIx = (t) => Math.min(WEEKS - 1, Math.floor((NOW - t) / (7 * 864e5)));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const norm = (p) => String(p).replace(/\\/g, '/').toLowerCase();
const unq = (s) => { try { return JSON.parse(`"${s}"`); } catch { return s; } };
const readText = (p, max = 400_000) => { try { const st = fs.statSync(p); return st.isFile() && st.size <= max ? fs.readFileSync(p, 'utf8') : ''; } catch { return ''; } };
const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const lsdir = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }); } catch { return []; } };
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const HEADLESS = new Set(['sdk-cli', 'sdk-ts', 'sdk-py']);
const MEM_RX = (p) => /(^|\/)(claude|agents|memory|claude\.local)\.md$/.test(p) || /\/(memory|memories|wiki|knowledge|brain)\//.test(p);
const SHELL_OUT = /\bgit\s+push\b|\bgh\s+(pr\s+(create|merge)|release\s+create|issue\s+comment)\b|\bnpm\s+publish\b|\bvercel\b[^\n]*--prod|\bnetlify\s+deploy\b|\bsupabase\s+(db\s+push|functions\s+deploy)\b|\bwrangler\s+(deploy|publish)\b|\bfly\s+deploy\b/i;
const isOutwardName = (name) => {
  if (/draft|artifact/i.test(name)) return false;
  const verb = name.split(/__|\.|\//).pop();
  return /(^|_)(send|post|publish|reply|forward|share|invite|tweet|postmessage)(_|$)/i.test(verb) || /create_event|create_comment|add_comment/i.test(verb);
};
const isOutwardTool = (name) => name.startsWith('mcp__') && isOutwardName(name);
// Words that mean you are fixing something, problems an agent reports about its own run,
// tools and scripts that read a number, and the measurable words a skill can name.
const FIX_RX = /\b(fix|fixed|fixing|wrong|broken|broke|undo|revert|reverted|roll ?back|mistake|incorrect|not right|does ?n[o']t work|did ?n[o']t work|messed|should ?n[o']t have|why did)\b/i;
const PROBLEM_RX = /\b(could ?n[o']t|could not|failed to|unable to|was ?n[o']t able|not able to|could not be read|expired|permission denied|blocked by|did ?n[o']t (run|send|work|finish))\b/i;
const DATA_RX = /analytics|run_report|stripe|search_?console|webmasters|\bgsc\b|ga4|posthog|mixpanel|amplitude|plausible|metric|stats|insight|report|dashboard|bigquery|kpi|numbers|scoreboard|funnel/i;
const TERM_RX = /\b(mrr|arr|revenue|sales|clicks?|impressions?|sign-?ups?|visits?|visitors?|views?|users?|customers?|leads?|replies|reply rate|open rate|conversions?|conversion rate|bookings?|calls?|connections?|comments?|followers?|subscribers?|downloads?|installs?|traffic|position|ranking|indexed|spend|roas|cac|churn|tickets?|score)\b/gi;
const SYSTEM_TAGS_RX = /<(system-reminder|task-notification|local-command-stdout|local-command-stderr|ide_selection|ide_opened_file|pasted_content|teammate-message)\b[^>]*>[\s\S]*?<\/\1[^>]*>/gi;
// What a run produced, as a set: skills it called, things it sent, and kinds of files it wrote
// outside temp folders. Digits are masked, so the same daily file counts as the same work.
const TEMP_RX = /\/(scratchpad|tmp|temp|\.cache|node_modules)\//;
const kindOf = (p) => { const parts = p.split('/'); const b = parts.pop().replace(/\d+/g, '#'); return (parts.pop() || '').replace(/\d+/g, '#') + '/' + b; };
// Sentences where an agent puts its number next to a reason or an action.
const CAUSE_RX = /\b(so|because|since|therefore|which is why|that's why|as a result|given|instead|until|unless)\b/i;
const ACTION_RX = /\b(rewr|draft|updat|send|sent|publish|paus|stop|skip|rais|lower|mov|add|remov|chang|request|propos|prioriti|focus|cut|doubl|test|switch|start|hold|wait|pick|chose|choos|drop)\w*/i;
const userText = (j) => {
  const c = j && j.message && j.message.content;
  const raw = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x && x.type === 'text').map((x) => x.text || '').join('\n') : '';
  return raw.replace(SYSTEM_TAGS_RX, ' ').slice(0, 3000).toLowerCase();
};
const TIER2_RX = /gbrain|mem0|memory|qdrant|chroma|pinecone|weaviate|pgvector|zep|letta|graphiti|supermemory|vector/i;
const BUILTIN_CMDS = new Set(['clear', 'compact', 'model', 'login', 'logout', 'mcp', 'config', 'help', 'resume', 'init', 'review', 'cost', 'status', 'memory', 'permissions', 'hooks', 'agents', 'doctor', 'exit', 'context', 'export', 'rewind', 'add-dir', 'remote-control', 'fast', 'ide', 'vim', 'theme', 'usage', 'plugin', 'bug', 'feedback', 'terminal-setup', 'upgrade', 'release-notes', 'statusline', 'output-style', 'pr-comments', 'security-review', 'todos', 'bashes', 'privacy-settings', 'install-github-app', 'migrate-installer']);

// ---------- 1. sessions ----------
function walk(dir, out = []) {
  for (const e of lsdir(dir)) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.jsonl')) { try { if (fs.statSync(p).mtimeMs >= SINCE) out.push(p); } catch {} }
  }
  return out;
}

async function readSession(file) {
  const rel = path.relative(PROJECTS, file).split(path.sep);
  const s = {
    tool: 'Claude Code', headless: false,
    id: path.basename(file, '.jsonl'), project: rel[0], sidechain: rel.includes('subagents'), sideKnown: false,
    entry: null, scheduledOrigin: false, modes: new Set(), cwd: null, models: new Set(),
    first: Infinity, last: 0, buckets: new Set(), days: new Set(), weeks: new Set(),
    tools: {}, skills: [], cmd0: null, task: null, promptHash: null, firstSkill: null, commands: new Set(), userSeen: false,
    outward: {}, memW: new Set(), memR: new Set(), worktree: false, subagents: 0, schedTools: 0,
    written: new Set(), edits: [], userTexts: [], agentText: '', lastText: '', lastEvent: null, dataReads: 0, acts: new Set(),
  };
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!s.sideKnown) { const m = /"isSidechain":(true|false)/.exec(line); if (m) { s.sideKnown = true; if (m[1] === 'true') s.sidechain = true; } }
    if (!s.entry) { const m = /"entrypoint":"([^"]+)"/.exec(line); if (m) s.entry = m[1]; }
    if (!s.cwd) { const m = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(line); if (m) s.cwd = unq(m[1]); }
    const tm = /"timestamp":"([^"]+)"/.exec(line);
    const t = tm ? Date.parse(tm[1]) : NaN;
    if (!(t >= SINCE)) continue;
    s.first = Math.min(s.first, t); s.last = Math.max(s.last, t);
    s.buckets.add(Math.floor(t / 600_000)); s.days.add(dayKey(t)); s.weeks.add(weekIx(t));
    if (line.includes('"turnOrigin":"scheduled"')) s.scheduledOrigin = true;
    for (const m of line.matchAll(/"permissionMode":"([^"]+)"/g)) s.modes.add(m[1]);
    const isUser = line.includes('"type":"user"') && !line.includes('"tool_use_id"');
    if (isUser && !line.includes('"isMeta":true')) {
      for (const m of line.matchAll(/<command-name>\/?([^<\s]+)<\/command-name>/g)) {
        const c = m[1].toLowerCase();
        if (BUILTIN_CMDS.has(c)) continue;
        s.commands.add(c);
        if (!s.userSeen && !s.cmd0) s.cmd0 = c;
      }
      if (!s.userSeen) {
        const tk = /<scheduled-task name=\\"([^"\\]+)\\"/.exec(line);
        if (tk) s.task = tk[1].toLowerCase();
        const c = /"(?:content|text)":"((?:[^"\\]|\\.){0,80})/.exec(line);
        if (c) { let h = 5381; for (const ch of c[1]) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; s.promptHash = h.toString(36); }
      }
      s.userSeen = true;
      // your own words, kept in memory only to look for fixes after an agent run
      if (!line.includes('"isCompactSummary":true') && s.userTexts.length < 400) {
        let j; try { j = JSON.parse(line); } catch {}
        const txt = userText(j);
        if (txt.trim() && !txt.includes('<command-name>') && !/^this session is being continued/.test(txt)) s.userTexts.push({ t, text: txt });
      }
    }
    if (line.includes('"type":"user"') && line.includes('"tool_use_id"')) s.lastEvent = line.includes('"is_error":true') ? 'toolError' : 'tool';
    if (line.includes('"type":"assistant"')) {
      const mm = /"model":"(claude-[^"]+)"/.exec(line); if (mm) s.models.add(mm[1]);
      if (line.includes('"isApiErrorMessage":true')) s.lastEvent = 'apiError';
      else if (line.includes('"type":"text"')) {
        let j; try { j = JSON.parse(line); } catch {}
        const c = j && j.message && j.message.content;
        const txt = Array.isArray(c) ? c.filter((x) => x && x.type === 'text').map((x) => x.text || '').join('\n') : '';
        if (txt.trim()) {
          s.lastText = txt.slice(-2000); s.lastEvent = 'text';
          if ((HEADLESS.has(s.entry) || s.scheduledOrigin) && s.agentText.length < 120_000) s.agentText += '\n' + txt.slice(0, 20_000);
        }
      }
    }
    if (!line.includes('"type":"tool_use"')) continue;
    for (const m of line.matchAll(/"type":"tool_use","id":"[^"]*","name":"([^"]+)","input":/g)) {
      const name = m[1];
      const snip = line.slice(m.index + m[0].length, m.index + m[0].length + 900);
      s.tools[name] = (s.tools[name] || 0) + 1;
      if (name.startsWith('mcp__') && DATA_RX.test(name)) s.dataReads++;
      if (name === 'Skill') { const k = /"skill":"([^"]+)"/.exec(snip); if (k) { const sk = k[1].toLowerCase(); s.skills.push(sk); if (!s.firstSkill) s.firstSkill = sk; if (DATA_RX.test(sk)) s.dataReads++; s.acts.add('skill:' + sk); } }
      else if (name === 'Agent' || name === 'Task') s.subagents++;
      else if (/^(CronCreate|ScheduleWakeup|RemoteTrigger)$/.test(name)) s.schedTools++;
      else if (name === 'EnterWorktree') s.worktree = true;
      else if (name === 'Bash' || name === 'PowerShell') {
        const c = /"command":"((?:[^"\\]|\\.){0,600})/.exec(snip);
        if (c) {
          const cmd = unq(c[1]);
          const o = SHELL_OUT.exec(cmd);
          if (o) { const k = 'shell: ' + o[0].replace(/\s+/g, ' ').trim().slice(0, 30); s.outward[k] = (s.outward[k] || 0) + 1; s.acts.add('send:' + k); }
          if (/git\s+worktree\s+add/.test(cmd)) s.worktree = true;
          if (/\.(mjs|cjs|js|py|sh|ps1)\b/.test(cmd) && DATA_RX.test(cmd)) s.dataReads++;
        }
      } else if (/^(Write|Edit|MultiEdit|NotebookEdit|Read)$/.test(name)) {
        const f = /"(?:file_path|notebook_path)":"((?:[^"\\]|\\.)*)"/.exec(snip);
        if (f) {
          const p = norm(unq(f[1]));
          if (MEM_RX(p)) (name === 'Read' ? s.memR : s.memW).add(p);
          else if (name !== 'Read') { s.written.add(p); if (!TEMP_RX.test(p)) s.acts.add('file:' + kindOf(p)); if (s.edits.length < 2000) s.edits.push({ t, p }); }
        }
      }
      if (isOutwardTool(name)) { const k = name.replace(/^mcp__/, '').replace(/__/g, ' '); s.outward[k] = (s.outward[k] || 0) + 1; s.acts.add('send:' + k); }
    }
  }
  s.headless = HEADLESS.has(s.entry) || s.scheduledOrigin;
  return s;
}

// ---------- 1b. other tools ----------
// Each reader returns sessions in the same shape as readSession. Cursor and Antigravity
// keep no per-step tool log we can read, so their sessions only carry activity (dates,
// mode, model, subagents) and count towards levels 1-2 and parallel work.
const blank = (tool, id, project) => ({
  tool, id, project, sidechain: false, sideKnown: true, entry: null, scheduledOrigin: false, headless: false, modes: new Set(), cwd: null, models: new Set(),
  first: Infinity, last: 0, buckets: new Set(), days: new Set(), weeks: new Set(),
  tools: {}, skills: [], cmd0: null, task: null, promptHash: null, firstSkill: null, commands: new Set(), userSeen: false,
  outward: {}, memW: new Set(), memR: new Set(), worktree: false, subagents: 0, schedTools: 0,
  written: new Set(), edits: [], userTexts: [], agentText: '', lastText: '', lastEvent: null, dataReads: 0, acts: new Set(),
});
const touch = (s, t, fine = true) => {
  if (!(t >= SINCE) || t > NOW + 864e5) return false;
  s.first = Math.min(s.first, t); s.last = Math.max(s.last, t);
  if (fine) s.buckets.add(Math.floor(t / 600_000));
  s.days.add(dayKey(t)); s.weeks.add(weekIx(t));
  return true;
};
const hash = (str) => { let h = 5381; for (const ch of String(str).slice(0, 80)) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); };
const CODEX_BUILTIN = /^(exec_command|shell|shell_command|local_shell_call|apply_patch|update_plan|view_image|write_stdin|read_file|list_dir|grep_files|web_search|unified_exec)$/;

// Codex: one JSONL "rollout" file per session under ~/.codex/sessions/YYYY/MM/DD/
async function readCodexSession(file) {
  const s = blank('Codex', path.basename(file, '.jsonl'), 'codex');
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    let j; try { j = JSON.parse(line); } catch { continue; }
    const p = j.payload || {};
    if (j.type === 'session_meta') {
      s.cwd = p.cwd || s.cwd; s.project = s.cwd ? `codex ${path.basename(s.cwd)}` : s.project;
      s.entry = [p.originator, p.source].filter(Boolean).join(' / ');
      s.headless = /exec/i.test(`${p.originator} ${p.source}`);
      if (p.agent_role || p.agent_path) s.sidechain = true;
    }
    if (!touch(s, Date.parse(j.timestamp))) continue;
    if (j.type === 'turn_context') { if (p.model) s.models.add(p.model); if (p.approval_policy) s.modes.add(`approval ${p.approval_policy}`); }
    if (j.type === 'event_msg' && p.type === 'user_message' && typeof p.message === 'string') {
      const m = /^\s*[/$]([a-z0-9][a-z0-9:_-]{1,60})/i.exec(p.message);
      if (m) { const c = m[1].toLowerCase(); s.commands.add(c); if (!s.userSeen) s.cmd0 = c; }
      if (!s.userSeen) s.promptHash = hash(p.message);
      s.userSeen = true;
      if (s.userTexts.length < 400) s.userTexts.push({ t: Date.parse(j.timestamp), text: p.message.slice(0, 3000).toLowerCase() });
    }
    if (j.type === 'event_msg' && p.type === 'agent_message' && typeof p.message === 'string' && p.message.trim()) {
      s.lastText = p.message.slice(-2000); s.lastEvent = 'text';
      if (s.agentText.length < 120_000) s.agentText += '\n' + p.message.slice(0, 20_000);
    }
    if (j.type !== 'response_item' || !/^(function_call|custom_tool_call|local_shell_call)$/.test(p.type)) continue;
    const name = p.name || p.type;
    s.tools[name] = (s.tools[name] || 0) + 1;
    const args = String(p.arguments ?? p.input ?? (p.action ? JSON.stringify(p.action) : ''));
    if (/^(exec_command|shell|shell_command|local_shell_call|unified_exec)$/.test(name)) {
      const o = SHELL_OUT.exec(args);
      if (o) { const k = 'shell: ' + o[0].replace(/\s+/g, ' ').trim().slice(0, 30); s.outward[k] = (s.outward[k] || 0) + 1; s.acts.add('send:' + k); }
      if (/git\s+worktree\s+add/.test(args)) s.worktree = true;
      if (DATA_RX.test(args)) s.dataReads++;
    } else if (name === 'apply_patch') {
      for (const m of args.matchAll(/\*\*\* (?:Add|Update) File: ([^\n\\]+)/g)) {
        const f = norm(m[1].trim());
        if (MEM_RX(f)) s.memW.add(f); else { s.written.add(f); if (!TEMP_RX.test(f)) s.acts.add('file:' + kindOf(f)); if (s.edits.length < 2000) s.edits.push({ t: Date.parse(j.timestamp), p: f }); }
      }
    } else if (/spawn|subagent|delegate/i.test(name)) s.subagents++;
    if (!CODEX_BUILTIN.test(name) && DATA_RX.test(name)) s.dataReads++;
    if (!CODEX_BUILTIN.test(name) && isOutwardName(name)) { const k = name.replace(/^mcp__/, '').replace(/__|\./g, ' '); s.outward[k] = (s.outward[k] || 0) + 1; s.acts.add('send:' + k); }
  }
  return s;
}

// Copies a SQLite file (with its -wal/-shm) to a temp folder and opens the copy, so the
// app that owns it is never locked or changed. Needs Node 22.13+ (node:sqlite).
let sqliteMod;
async function openCopy(dbFile) {
  if (sqliteMod === undefined) {
    const ew = process.emitWarning;
    process.emitWarning = (w, ...a) => { if (/sqlite/i.test(String(w))) return; return ew.call(process, w, ...a); };
    try { sqliteMod = await import('node:sqlite'); } catch { sqliteMod = null; }
  }
  if (!sqliteMod) return { db: null, note: 'needs Node 22.13 or newer' };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-agent-levels-'));
  for (const ext of ['', '-wal', '-shm']) if (exists(dbFile + ext)) fs.copyFileSync(dbFile + ext, path.join(dir, path.basename(dbFile) + ext));
  const db = new sqliteMod.DatabaseSync(path.join(dir, path.basename(dbFile)), { readOnly: true });
  return { db, close: () => { try { db.close(); } catch {} try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} } };
}
const fromFileUri = (u) => { try { const p = decodeURIComponent(String(u).replace(/^file:\/\//, '')); return process.platform === 'win32' ? p.replace(/^\/([a-zA-Z]:)/, '$1') : p; } catch { return null; } };

// Cursor: chat metadata in its global state.vscdb (composerData / composerHeaders);
// background agents in remoteAgentHeaders. Message content is not read.
async function readCursor() {
  const base = process.platform === 'win32' ? path.join(process.env.APPDATA || '', 'Cursor') : process.platform === 'darwin' ? path.join(HOME, 'Library', 'Application Support', 'Cursor') : path.join(HOME, '.config', 'Cursor');
  const dbFile = path.join(base, 'User', 'globalStorage', 'state.vscdb');
  const src = { tool: 'Cursor', folder: path.dirname(dbFile), found: exists(dbFile), detail: 'dates, mode, model and subagents per chat; no tool calls' };
  const workspaces = lsdir(path.join(base, 'User', 'workspaceStorage')).map((e) => { try { return fromFileUri(JSON.parse(readText(path.join(base, 'User', 'workspaceStorage', e.name, 'workspace.json'))).folder); } catch { return null; } }).filter((p) => p && exists(p));
  if (!src.found) return { src, sessions: [], workspaces };
  const { db, close, note } = await openCopy(dbFile);
  if (!db) return { src: { ...src, note }, sessions: [], workspaces };
  const sessions = [];
  try {
    const hdr = new Map();
    try { for (const r of db.prepare('select composerId, createdAt, lastUpdatedAt, isSubagent from composerHeaders').all()) hdr.set(r.composerId, r); } catch {}
    for (const r of db.prepare("select value from cursorDiskKV where key like 'composerData:%'").all()) {
      let j; try { j = JSON.parse(r.value); } catch { continue; }
      const h = hdr.get(j.composerId) || {};
      const s = blank('Cursor', j.composerId, 'cursor');
      const created = Number(j.createdAt || h.createdAt), updated = Number(j.lastUpdatedAt || h.lastUpdatedAt || created);
      touch(s, created, false); touch(s, updated, false);
      if (!s.days.size) continue;
      s.sidechain = !!h.isSubagent;
      if (j.unifiedMode) s.modes.add(j.unifiedMode);
      const model = j.modelConfig && (j.modelConfig.modelName || j.modelConfig.model); if (model) s.models.add(String(model));
      s.subagents = (j.subagentComposerIds || []).length;
      sessions.push(s);
    }
    try {
      for (const r of db.prepare('select sessionId, updatedAtMs from remoteAgentHeaders').all()) {
        const s = blank('Cursor', r.sessionId, 'cursor background agents'); s.headless = true;
        if (touch(s, Number(r.updatedAtMs), false)) sessions.push(s);
      }
    } catch {}
  } finally { close(); }
  return { src: { ...src, sessions: sessions.length }, sessions, workspaces };
}

// Antigravity (Google, Gemini models): conversation_summaries.db per install. Reads ids,
// step counts, dates, workspace, source and parent links; never titles or previews.
async function readAntigravity() {
  const roots = ['antigravity', 'antigravity-ide'].map((d) => path.join(HOME, '.gemini', d)).filter(exists);
  const src = { tool: 'Antigravity', folder: roots[0] || path.join(HOME, '.gemini', 'antigravity'), found: roots.length > 0, detail: 'every step: step type, time, model, whether you typed; no tool arguments' };
  const sessions = [], workspaces = [], sources = new Set();
  for (const root of roots) {
    const dbFile = path.join(root, 'conversation_summaries.db');
    if (exists(dbFile)) {
      const { db, close, note } = await openCopy(dbFile);
      if (!db) { src.note = note; continue; }
      try {
        for (const r of db.prepare('select conversation_id, step_count, last_modified_time, last_user_input_time, workspace_uris, source, parent_conversation_id, nesting_depth from conversation_summaries').all()) {
          const s = blank('Antigravity', r.conversation_id, 'antigravity');
          touch(s, Date.parse(r.last_user_input_time), false); touch(s, Date.parse(r.last_modified_time), false);
          if (!s.days.size) continue;
          s.sidechain = !!(r.parent_conversation_id || r.nesting_depth > 0);
          if (r.source) { sources.add(r.source); s.entry = r.source; }
          s.headless = /api|sched|cron|trigger|automat|background/i.test(r.source || '');
          for (const u of String(r.workspace_uris || '').split(/[\s,;]+|","|\["|"\]/)) { const p = u && fromFileUri(u.replace(/^\["?|"?\]$/g, '')); if (p && exists(p)) { workspaces.push(p); if (!s.cwd) s.cwd = p; } }
          s.tools.steps = Number(r.step_count) || 0;
          readAgTranscript(s, path.join(root, 'brain', r.conversation_id, '.system_generated', 'logs', 'transcript.jsonl'));
          sessions.push(s);
        }
      } catch {} finally { close(); }
    } else {
      for (const e of lsdir(path.join(root, 'conversations'))) {
        const s = blank('Antigravity', e.name.replace(/\.\w+$/, ''), 'antigravity');
        try { const st = fs.statSync(path.join(root, 'conversations', e.name)); touch(s, st.birthtimeMs || st.mtimeMs, false); touch(s, st.mtimeMs, false); } catch {}
        if (s.days.size) sessions.push(s);
      }
    }
  }
  return { src: { ...src, sessions: sessions.length, sourcesSeen: [...sources] }, sessions, workspaces };
}

// Antigravity's per-conversation step log: step type, source, time and model for each step.
// Only those fields are read; "content" is skipped.
function readAgTranscript(s, file) {
  const text = readText(file, 200_000_000);
  if (!text) return;
  let userSteps = 0;
  for (const line of text.split(/\r?\n/)) {
    let j; try { j = JSON.parse(line); } catch { continue; }
    touch(s, Date.parse(j.created_at));
    if (j.model) s.models.add(String(j.model));
    if (j.source === 'USER_EXPLICIT') userSteps++;
    if (j.type && !/^(USER_INPUT|PLANNER_RESPONSE)$/.test(j.type)) s.tools[j.type] = (s.tools[j.type] || 0) + 1;
    if (/SUBAGENT|SPAWN|DELEGATE/.test(j.type || '')) s.subagents++;
  }
  if (!userSteps) s.headless = true;
  s.detail = 'steps';
}

// Gemini CLI: saved chats under ~/.gemini/tmp/<project>/chats/*.json (activity only).
function readGeminiCli() {
  const root = path.join(HOME, '.gemini', 'tmp');
  const sessions = [];
  for (const proj of lsdir(root)) {
    if (!proj.isDirectory()) continue;
    for (const e of lsdir(path.join(root, proj.name, 'chats'))) {
      if (!e.name.endsWith('.json')) continue;
      const s = blank('Gemini CLI', e.name.replace(/\.json$/, ''), `gemini ${proj.name.slice(0, 8)}`);
      try { const st = fs.statSync(path.join(root, proj.name, 'chats', e.name)); touch(s, st.birthtimeMs || st.mtimeMs, false); touch(s, st.mtimeMs, false); } catch {}
      if (s.days.size) sessions.push(s);
    }
  }
  return { src: { tool: 'Gemini CLI', folder: root, found: exists(root), sessions: sessions.length, detail: 'dates per chat only' }, sessions };
}


// ---------- 2. skills, memory, schedulers ----------
function skillDirs(root, depth = 0, out = []) {
  for (const e of lsdir(root)) {
    if (!e.isDirectory()) continue;
    const p = path.join(root, e.name);
    if (exists(path.join(p, 'SKILL.md'))) out.push({ name: e.name.toLowerCase(), file: path.join(p, 'SKILL.md') });
    else if (depth < 2) skillDirs(p, depth + 1, out);
  }
  return out;
}
function commandFiles(root) {
  return lsdir(root).filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => ({ name: e.name.slice(0, -3).toLowerCase(), file: path.join(root, e.name) }));
}
const METRIC_RX = /\b(metric|metrics|kpi|kpis|target|goal|number i move|mrr|revenue|conversion|clicks|sign-?ups|rate|per week|week by week)\b/i;

function readMcpServers(cwds) {
  const names = new Set();
  const take = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) names.add(k); };
  try {
    const j = JSON.parse(readText(path.join(HOME, '.claude.json'), 50_000_000) || '{}');
    take(j.mcpServers);
    for (const p of Object.values(j.projects || {})) take(p && p.mcpServers);
  } catch {}
  for (const c of cwds) { try { take(JSON.parse(readText(path.join(c, '.mcp.json')) || '{}').mcpServers); } catch {} }
  return [...names];
}

function scriptMentions(text, skillNames) {
  const cmds = new Set();
  for (const m of text.matchAll(/(?:^|["'\s(])\/([a-z][a-z0-9:-]{2,60})(?=[\s"')]|$)/gm)) if (skillNames.has(m[1])) cmds.add(m[1]);
  return [...cmds];
}
const SCRIPT_RX = /("[^"]+\.(?:ps1|bat|cmd|sh|py|mjs|cjs|js)"|[^\s"]+\.(?:ps1|bat|cmd|sh|py|mjs|cjs|js))/gi;
function followScripts(text, seen = new Set(), depth = 0) {
  let all = text;
  if (depth > 2) return all;
  for (const m of text.matchAll(SCRIPT_RX)) {
    const p = m[1].replace(/^"|"$/g, '');
    if (seen.has(p) || !path.isAbsolute(p)) continue;
    seen.add(p);
    const t = readText(p);
    if (t) all += '\n' + followScripts(t, seen, depth + 1);
  }
  return all;
}

const AGENT_CLI_RX = /\b(claude|codex|gemini|cursor-agent|agy|antigravity)(\.exe|\.cmd)?\b/i;
function schedulers(cwds, skillNames) {
  const out = [];
  const add = (source, name, text, lastRun, times = []) => {
    const full = followScripts(text);
    if (!AGENT_CLI_RX.test(full)) return;
    out.push({ source, name, lastRun: lastRun || null, ranInWindow: lastRun ? Date.parse(lastRun) >= SINCE : null, commands: scriptMentions(full, skillNames), times: [...new Set(times)].sort() });
  };
  const hhmm = (h, m) => `${pad(Number(h))}:${pad(Number(m))}`;
  if (process.platform === 'win32') {
    try {
      const ps = "Get-ScheduledTask | Where-Object { $_.State -ne 'Disabled' -and $_.TaskPath -notlike '\\Microsoft\\*' } | ForEach-Object { $t = $_; $s = ($t.Actions | ForEach-Object { \"$($_.Execute) $($_.Arguments)\" }) -join ' ; '; if ($s -match 'claude|codex|gemini|cursor-agent|\\.ps1|\\.bat|\\.cmd|\\.py|\\.mjs|\\.js|\\.sh') { $i = $t | Get-ScheduledTaskInfo; [pscustomobject]@{ n = $t.TaskName; a = $s; l = $i.LastRunTime.ToString('o'); r = (($t.Triggers | ForEach-Object { $_.StartBoundary }) -join ',') } } } | ConvertTo-Json -Compress";
      const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', timeout: 60_000, windowsHide: true }).trim();
      const arr = raw ? [].concat(JSON.parse(raw)) : [];
      for (const r of arr) add('Windows Task Scheduler', r.n, r.a || '', r.l && !r.l.startsWith('0001') ? r.l : null, String(r.r || '').split(',').map((b) => /T(\d\d):(\d\d)/.exec(b)).filter(Boolean).map((m) => hhmm(m[1], m[2])));
    } catch {}
  } else {
    try {
      const cron = execFileSync('crontab', ['-l'], { encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] });
      cron.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#')).forEach((l, i) => { const f = l.trim().split(/\s+/); add('crontab', `cron line ${i + 1}`, l, null, /^\d+$/.test(f[0]) && /^\d+$/.test(f[1]) ? [hhmm(f[1], f[0])] : []); });
    } catch {}
    const la = path.join(HOME, 'Library', 'LaunchAgents');
    for (const e of lsdir(la)) if (e.name.endsWith('.plist')) add('launchd', e.name.replace(/\.plist$/, ''), readText(path.join(la, e.name)));
  }
  for (const e of lsdir(path.join(CLAUDE, 'scheduled-tasks'))) {
    if (e.isDirectory()) out.push({ source: 'Claude app scheduled task', name: e.name, lastRun: null, ranInWindow: null, commands: [], times: [] });
  }
  for (const c of cwds) {
    const wf = path.join(c, '.github', 'workflows');
    for (const e of lsdir(wf)) {
      if (!/\.ya?ml$/.test(e.name)) continue;
      const t = readText(path.join(wf, e.name));
      if (/anthropics\/claude-code-action|openai\/codex-action|run-gemini-cli|\b(claude|gemini|cursor-agent)\s+(-p|--print)\b|\bcodex\s+exec\b/i.test(t)) out.push({ source: 'GitHub Actions', name: `${path.basename(c)}/${e.name}`, lastRun: null, ranInWindow: null, commands: scriptMentions(t, skillNames), times: [] });
    }
  }
  return out;
}

// ---------- 3. run ----------
const files = walk(PROJECTS);
const sessions = [];
for (const f of files) { try { const s = await readSession(f); if (s.buckets.size) sessions.push(s); } catch {} }
const sources = [{ tool: 'Claude Code', folder: PROJECTS, found: exists(PROJECTS), sessions: sessions.filter((x) => !x.sidechain).length, detail: 'every step: tools, skills, commands, permission modes' }];
const codexFiles = walk(path.join(CODEX, 'sessions'));
let codexN = 0;
for (const f of codexFiles) { try { const s = await readCodexSession(f); if (s.days.size) { sessions.push(s); codexN++; } } catch {} }
sources.push({ tool: 'Codex', folder: path.join(CODEX, 'sessions'), found: exists(CODEX), sessions: codexN, detail: 'every step: tools, commands, approval policy', note: 'reader written from the published format; not yet run on real Codex logs' });
const otherWorkspaces = [];
for (const r of [await readCursor(), await readAntigravity(), readGeminiCli()]) { sources.push(r.src); sessions.push(...r.sessions); otherWorkspaces.push(...(r.workspaces || [])); }
const main = sessions.filter((s) => !s.sidechain);
const side = sessions.filter((s) => s.sidechain);
const cwds = [...new Set([...main.map((s) => s.cwd), ...otherWorkspaces].filter((c) => c && exists(c)))];

const skillFiles = [
  ...skillDirs(path.join(CLAUDE, 'skills')), ...commandFiles(path.join(CLAUDE, 'commands')),
  ...skillDirs(path.join(CODEX, 'skills')), ...commandFiles(path.join(CODEX, 'prompts')),
  ...skillDirs(path.join(HOME, '.cursor', 'skills')), ...skillDirs(path.join(HOME, '.gemini', 'skills')), ...skillDirs(path.join(HOME, '.agents', 'skills')),
  ...cwds.flatMap((c) => [
    ...skillDirs(path.join(c, '.claude', 'skills')), ...commandFiles(path.join(c, '.claude', 'commands')),
    ...skillDirs(path.join(c, '.codex', 'skills')), ...skillDirs(path.join(c, '.agents', 'skills')),
    ...skillDirs(path.join(c, '.cursor', 'skills')), ...commandFiles(path.join(c, '.cursor', 'commands')),
    ...skillDirs(path.join(c, '.agent', 'skills')), ...commandFiles(path.join(c, '.agent', 'workflows')),
  ]),
];
const taskSpecs = lsdir(path.join(CLAUDE, 'scheduled-tasks')).filter((e) => e.isDirectory() && exists(path.join(CLAUDE, 'scheduled-tasks', e.name, 'SKILL.md'))).map((e) => ({ name: e.name.toLowerCase(), file: path.join(CLAUDE, 'scheduled-tasks', e.name, 'SKILL.md') }));
const skillByName = new Map();
for (const f of skillFiles) if (!skillByName.has(f.name)) skillByName.set(f.name, f.file);
const skillNames = new Set(skillByName.keys());
for (const f of taskSpecs) if (!skillByName.has(f.name)) skillByName.set(f.name, f.file);
const isLocalSkill = (n) => skillNames.has(n) || skillNames.has(n.split(':').pop());

const activeWeeks = new Set(main.flatMap((s) => [...s.weeks]));
const activeDays = new Set(main.flatMap((s) => [...s.days]));
const half = (n) => Math.max(1, Math.ceil(n / 2));
const headless = main.filter((s) => s.headless);
const interactive = main.filter((s) => !headless.includes(s));

// skills
const skillUse = new Map();
for (const s of main) {
  for (const n of new Set([...s.skills, ...s.commands])) {
    if (!isLocalSkill(n)) continue;
    const u = skillUse.get(n) || { name: n, sessions: 0, weeks: new Set() };
    u.sessions++; s.weeks.forEach((w) => u.weeks.add(w)); skillUse.set(n, u);
  }
}
const skillWeeks = new Set([...skillUse.values()].flatMap((u) => [...u.weeks]));
const pluginSkillUses = main.reduce((a, s) => a + [...new Set([...s.skills, ...s.commands])].filter((n) => !isLocalSkill(n) && n.includes(':')).length, 0);

// memory
const claudeMd = [path.join(CLAUDE, 'CLAUDE.md'), path.join(CODEX, 'AGENTS.md'), path.join(HOME, '.gemini', 'GEMINI.md'), ...cwds.flatMap((c) => ['CLAUDE.md', '.claude/CLAUDE.md', 'AGENTS.md', 'CLAUDE.local.md', 'GEMINI.md'].map((f) => path.join(c, f)))].filter(exists);
const cursorRules = cwds.reduce((a, c) => a + lsdir(path.join(c, '.cursor', 'rules')).filter((e) => /\.mdc?$/.test(e.name)).length + (exists(path.join(c, '.cursorrules')) ? 1 : 0), 0);
const memDirs = lsdir(PROJECTS).filter((e) => e.isDirectory()).map((e) => path.join(PROJECTS, e.name, 'memory')).filter(exists);
const memNotes = memDirs.reduce((a, d) => a + lsdir(d).filter((e) => e.name.endsWith('.md')).length, 0);
const memWrites = main.reduce((a, s) => a + s.memW.size, 0);
const memWriteSessions = main.filter((s) => s.memW.size).length;
const allTools = new Set(sessions.flatMap((s) => Object.keys(s.tools)));
const mcp = readMcpServers(cwds);
const tier2 = mcp.filter((n) => TIER2_RX.test(n)).filter((n) => [...allTools].some((t) => t.toLowerCase().startsWith(`mcp__${n.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}__`)));
const memoryTier = tier2.length ? 2 : claudeMd.length + memNotes + cursorRules > 0 ? 1 : 0;

// ---------- trust: what happens after an agent runs ----------
// Your own sessions (not runs of the same agent) within 24 hours after a run count as a fix
// when you edit a file the run wrote, or when a message of yours names the agent (or a file
// it wrote) and uses a fixing word. Only counts and dates leave this function.
const FOLLOW_MS = 24 * 3600_000;
const GENERIC_FILES = new Set(['readme.md', 'index.html', 'index.json', 'package.json', 'spec.json', 'report.html', 'notes.md', 'todo.md', 'output.md', 'result.json']);
const yourMsgs = [], yourEdits = [];
for (const s of main) {
  if (s.headless) continue;
  const own = new Set([s.cmd0, s.firstSkill, s.task].filter(Boolean));
  for (const u of s.userTexts) yourMsgs.push({ ...u, own });
  for (const e of s.edits) yourEdits.push({ ...e, own });
}
// Claude's judgement of each agent's decision sentences, from a file it writes
// (see SKILL.md): { "<agent key>": { "judgedRuns": 12, "runsWithDecision": 7 } }
const DECIDED = (() => { if (!DECISIONS) return {}; try { return JSON.parse(readText(path.resolve(DECISIONS)) || '{}'); } catch { return {}; } })();
const VARY_MIN = 0.3;
const jaccardDist = (a, b) => { if (!a.size && !b.size) return 0; let i = 0; for (const x of a) if (b.has(x)) i++; return 1 - i / (a.size + b.size - i); };
const clean = (x) => x.replace(/[*_`#>|]+/g, ' ').replace(/^\s*[-•\d.)]+\s+/, '').replace(/\s+/g, ' ').trim();
function decisionSentences(text, termRx) {
  if (!termRx || !text) return [];
  const out = [];
  for (const raw of text.split(/(?<=[.!?])\s+|\n+/)) {
    const x = clean(raw);
    if (x.length < 20 || !termRx.test(x) || !(CAUSE_RX.test(x) || ACTION_RX.test(x))) continue;
    out.push({ x: x.length > 220 ? x.slice(0, 217).replace(/\s\S*$/, '') + '...' : x, cause: CAUSE_RX.test(x) });
  }
  return [...new Map(out.sort((a, b) => b.cause - a.cause).map((o) => [o.x, o.x])).values()].slice(0, 3);
}
const minuteOfDay = (t) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
const toMin = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
function trustOf(key, bare, runs, specText, times) {
  const sorted = [...runs].sort((a, b) => a.first - b.first);
  const names = new Set([bare, bare.replace(/[-_:]/g, ' ')]);
  const tok = bare.split(/[-_:\s]+/).filter(Boolean);
  if (tok.length >= 3) { const tail = tok.slice(-2).join(' '); if (tail.length >= 8) names.add(tail); }
  const files = new Set(sorted.flatMap((r) => [...r.written]));
  const baseNames = new Set([...files].map((p) => p.split('/').pop()).filter((b) => b.length >= 8 && !GENERIC_FILES.has(b)));
  const mentions = (txt) => [...names].some((n) => txt.includes(n)) || [...baseNames].some((b) => txt.includes(b));
  const runBefore = (t) => { let r = null; for (const x of sorted) { if (x.last <= t) r = x; else break; } return r && t - r.last <= FOLLOW_MS ? r : null; };
  const fixed = new Map();
  for (const m of yourMsgs) {
    if (m.own.has(bare) || m.own.has(key)) continue;
    if (!FIX_RX.test(m.text) || !mentions(m.text)) continue;
    const r = runBefore(m.t); if (r && !fixed.has(r)) fixed.set(r, m.t);
  }
  for (const e of yourEdits) {
    if (e.own.has(bare) || e.own.has(key) || !files.has(e.p)) continue;
    const r = runBefore(e.t); if (r && r.written.has(e.p) && !fixed.has(r)) fixed.set(r, e.t);
  }
  const failed = sorted.filter((r) => r.lastEvent === 'toolError' || r.lastEvent === 'apiError' || PROBLEM_RX.test(r.lastText));
  // on time: within 60 minutes after a scheduled start time
  let late = null;
  if (times.length) {
    const mins = times.map(toMin).sort((a, b) => a - b);
    late = sorted.filter((r) => { const m = minuteOfDay(r.first); const before = mins.filter((x) => x <= m); const start = before.length ? before[before.length - 1] : mins[mins.length - 1] - 1440; return m - start > 60; }).length;
  }
  // its number: the skill names what it measures, a run reads a number source, and its own
  // replies cite that measure next to a figure
  const terms = [...new Set([...(specText.match(TERM_RX) || [])].map((x) => x.toLowerCase().replace(/s$/, '')))].slice(0, 12);
  const termRx = terms.length ? new RegExp(`(\\d[\\d,.]*%?\\s+(?:\\S+\\s+){0,2}(?:${terms.join('|')}))|(?:\\b(?:${terms.join('|')})s?\\b[^\\d\\n]{0,25}\\d)`, 'i') : null;
  const readsNumber = sorted.filter((r) => r.dataReads > 0).length;
  const citesNumber = termRx ? sorted.filter((r) => termRx.test(r.agentText)).length : 0;
  let streak = 0; for (let i = sorted.length - 1; i >= 0 && !fixed.has(sorted[i]); i--) streak++;
  const n = sorted.length;
  // a report does the same work every run; an agent that decides from its number does not
  // compare each run that produced something with the one before it that did
  const producing = sorted.filter((r) => r.acts.size);
  const pairs = Math.max(0, producing.length - 1);
  let changed = 0; for (let i = 1; i < producing.length; i++) if (jaccardDist(producing[i - 1].acts, producing[i].acts) >= VARY_MIN) changed++;
  const varies = pairs >= 1 && changed >= Math.ceil(pairs / 3);
  // the agent's own sentences that put its number next to a reason or an action, from its
  // last 12 runs, for Claude to judge
  const recent = sorted.slice(-12);
  const candidates = recent.map((r) => ({ date: dayKey(r.first), sentences: decisionSentences(r.agentText, termRx) }));
  const judged = DECIDED[key] || DECIDED[bare] || null;
  const judgedRuns = judged ? Number(judged.judgedRuns) || recent.length : 0;
  const decisionRuns = judged ? Number(judged.runsWithDecision) || 0 : null;
  const why = [];
  if (n < 4) why.push(`only ${n} ${n === 1 ? 'run' : 'runs'}, 4 needed to judge`);
  if (fixed.size / n >= 0.1) why.push(`you fixed ${fixed.size} of ${n} runs afterwards`);
  if (failed.length / n >= 0.1) why.push(`${failed.length} of ${n} runs failed or reported a problem`);
  if (late !== null && late / n >= 0.1) why.push(`${late} of ${n} runs started over an hour late`);
  if (!terms.length) why.push('its skill names no measure');
  if (pairs >= 1 && !varies) why.push(`its work changed from the run before in only ${changed} of ${pairs} runs, like a report`);
  else if (n >= 2 && !pairs) why.push('too few runs that produced something to compare');
  if (terms.length && !judged) why.push('its decisions are not judged yet (decisionCandidates, then --decisions)');
  else if (judged && decisionRuns < half(judgedRuns)) why.push(`a decision based on its number in ${decisionRuns} of ${judgedRuns} runs`);
  return {
    runs: n, fixedRuns: fixed.size, fixDates: [...new Set([...fixed.values()].map(dayKey))].sort(), runsSinceLastFix: streak,
    failedRuns: failed.length, lateRuns: late, scheduledAt: [...new Set(times)].sort(),
    measures: terms, runsReadingANumber: readsNumber, runsCitingItsNumber: citesNumber,
    workChangedRuns: pairs ? `${changed} of ${pairs}` : null,
    decisions: judged ? { judgedRuns, runsWithDecision: decisionRuns } : null,
    decisionCandidates: candidates.filter((c) => c.sentences.length),
    decisionCandidateRuns: candidates.length,
    proven: why.length === 0, notProvenBecause: why,
  };
}

// schedulers and recurring agents
const sched = schedulers(cwds, skillNames);
const groups = new Map();
for (const s of headless) {
  const base = s.task || s.cmd0 || s.firstSkill || `agent without a skill (${path.basename(s.cwd || s.project)}, prompt ${s.promptHash || '?'})`;
  const key = s.tool === 'Claude Code' ? base : `${s.tool}: ${base}`;
  const g = groups.get(key) || { key, sessions: [] };
  g.sessions.push(s); groups.set(key, g);
}
const agents = [...groups.values()].map((g) => {
  const ss = g.sessions;
  const perDay = {}; for (const s of ss) { const d = dayKey(s.first); perDay[d] = (perDay[d] || 0) + 1; }
  const outward = {}; for (const s of ss) for (const [k, v] of Object.entries(s.outward)) outward[k] = (outward[k] || 0) + v;
  const bare = g.key.replace(/^(Codex|Cursor|Antigravity|Gemini CLI): /, '');
  const specFile = skillByName.get(bare) || skillByName.get(bare.split(':').pop());
  const specText = specFile ? readText(specFile) : '';
  const schedEntries = sched.filter((e) => e.commands.includes(bare) || (e.source === 'Claude app scheduled task' && e.name.toLowerCase() === g.key));
  const scheduledBy = schedEntries.map((e) => `${e.source}: ${e.name}`);
  const days = Object.keys(perDay);
  const weeks = new Set(ss.flatMap((s) => [...s.weeks]));
  const recurring = (days.length >= 2 && median(Object.values(perDay)) <= 4) || scheduledBy.length > 0 || ss.some((s) => s.scheduledOrigin);
  return {
    key: g.key, tool: ss[0].tool, runs: ss.length, days: days.length, weeks: weeks.size, recurring,
    scheduledBy, scheduledInApp: ss.some((s) => s.scheduledOrigin),
    spec: !!specFile, specHasMetric: METRIC_RX.test(specText),
    outwardActions: Object.values(outward).reduce((a, b) => a + b, 0), outward,
    permissionModes: [...new Set(ss.flatMap((s) => [...s.modes]))],
    models: [...new Set(ss.flatMap((s) => [...s.models]))],
    lastRun: new Date(Math.max(...ss.map((s) => s.last))).toISOString(),
    projects: [...new Set(ss.map((s) => s.project))],
    memoryFiles: [...new Set(ss.flatMap((s) => [...s.memR, ...s.memW]))],
    trust: trustOf(g.key, bare, ss, specText, schedEntries.flatMap((e) => e.times || [])),
    _weeks: weeks,
  };
}).sort((a, b) => b.runs - a.runs);
const recurring = agents.filter((a) => a.recurring);
const agentWeeks = new Set(recurring.flatMap((a) => [...a._weeks]));
const departments = recurring.filter((a) => a.spec);
const autonomous = departments.filter((a) => a.outwardActions > 0);
const proven = autonomous.filter((a) => a.trust.proven);

// shared memory between departments
const pathUsers = new Map();
for (const d of departments) for (const p of d.memoryFiles) pathUsers.set(p, (pathUsers.get(p) || new Set()).add(d.key));
const explicitShared = [...pathUsers.values()].some((u) => u.size >= 2);
const projUsers = new Map();
for (const d of departments) for (const p of d.projects) projUsers.set(p, (projUsers.get(p) || new Set()).add(d.key));
const implicitShared = [...projUsers.entries()].some(([p, u]) => u.size >= 2 && (exists(path.join(PROJECTS, p, 'memory')) || claudeMd.length));
const sharedMemory = departments.length >= 2 && (explicitShared || implicitShared);

// parallel work
const bucketUsers = new Map();
for (const s of main) for (const b of s.buckets) bucketUsers.set(b, (bucketUsers.get(b) || 0) + 1);
const parallelDays = new Set([...bucketUsers.entries()].filter(([, n]) => n >= 2).map(([b]) => dayKey(b * 600_000)));
const subagentRuns = side.length + main.reduce((a, s) => a + s.subagents, 0);
const worktrees = main.filter((s) => s.worktree).length;

// ---------- 4. levels ----------
const A = activeWeeks.size;
const L = {};
L[1] = {
  status: main.length ? 'reached' : 'absent',
  evidence: [
    `${main.length} sessions on ${activeDays.size} of the last ${DAYS} days (${interactive.length} with you at the keyboard, ${headless.length} without)`,
    `By tool: ${Object.entries(main.reduce((o, x) => { o[x.tool] = (o[x.tool] || 0) + 1; return o; }, {})).map(([k, v]) => `${k} ${v}`).join(', ')}`,
  ],
};
L[2] = {
  status: skillNames.size && memoryTier >= 1 && skillWeeks.size >= half(A) ? 'reached' : (skillUse.size || memWrites) ? 'pilot' : 'absent',
  evidence: [
    `${skillNames.size} skills of your own; ${skillUse.size} used, in ${skillWeeks.size} of ${A} active weeks`,
    `Memory: ${claudeMd.length} CLAUDE.md files and ${memNotes} memory notes; agents updated memory files in ${memWriteSessions} sessions`,
  ],
};
L[3] = {
  status: recurring.length && agentWeeks.size >= half(A) ? 'reached' : (headless.length || sched.length) ? 'pilot' : 'absent',
  evidence: [
    `${recurring.length} agents run by themselves (on a schedule or on 2+ days), active in ${agentWeeks.size} of ${A} active weeks`,
    `Schedules that start an AI agent: ${Object.entries(sched.reduce((o, e) => { o[e.source] = (o[e.source] || 0) + 1; return o; }, {})).map(([k, v]) => `${v} in ${k}`).join(', ') || 'none found'}`,
  ],
};
L[4] = {
  status: departments.length >= 2 && departments.filter((d) => d.specHasMetric).length >= half(departments.length) && proven.length >= half(departments.length) ? 'reached' : (departments.length || autonomous.length) ? 'pilot' : 'absent',
  evidence: [
    `${departments.length} recurring agents run from a written skill, ${departments.filter((d) => d.specHasMetric).length} of them with a metric in the skill`,
    `${autonomous.length} of them ${autonomous.length === 1 ? 'acts' : 'act'} outside your computer with no one in the session (send, post, publish, push), and ${proven.length} ${proven.length === 1 ? 'has' : 'have'} earned it: 4+ runs, fewer than 1 in 10 fixed by you afterwards, failed or late, work that changes between runs, and a decision based on ${proven.length === 1 ? 'its' : 'their'} number in most runs`,
  ],
};
L[5] = {
  status: L[4].status === 'reached' && sharedMemory && parallelDays.size >= half(activeDays.size) ? 'reached' : (sharedMemory || tier2.length || worktrees) ? 'pilot' : 'absent',
  evidence: [
    `Shared memory between agents: ${sharedMemory ? 'yes' : 'no'}${tier2.length ? `; searchable memory server in use: ${tier2.join(', ')}` : ''}`,
    `Work in parallel on ${parallelDays.size} of ${activeDays.size} active days; ${subagentRuns} subagent runs; ${worktrees} ${worktrees === 1 ? 'session' : 'sessions'} in a git worktree`,
  ],
};
let current = 0;
for (let n = 1; n <= 5; n++) { if (L[n].status === 'reached' && current === n - 1) current = n; }
// a level above the current one that shows up at all is a pilot (it may even be "reached"
// on its own while a lower level is still missing)
const pilots = [1, 2, 3, 4, 5].filter((n) => n > current && L[n].status !== 'absent');

const result = {
  scannedAt: new Date(NOW).toISOString(),
  window: { days: DAYS, from: dayKey(SINCE), to: dayKey(NOW), activeWeeks: A, activeDays: activeDays.size },
  logs: { sessions: main.length, interactive: interactive.length, withoutYou: headless.length, subagentRuns, byTool: main.reduce((o, x) => { o[x.tool] = (o[x.tool] || 0) + 1; return o; }, {}) },
  sources,
  entrypoints: main.reduce((o, s) => { o[s.entry || 'unknown'] = (o[s.entry || 'unknown'] || 0) + 1; return o; }, {}),
  skills: { own: skillNames.size, used: [...skillUse.values()].map((u) => ({ name: u.name, sessions: u.sessions, weeks: u.weeks.size })).sort((a, b) => b.sessions - a.sessions).slice(0, 25), pluginSkillUses },
  memory: { tier: memoryTier, claudeMdFiles: claudeMd.length, memoryNotes: memNotes, sessionsThatUpdatedMemory: memWriteSessions, searchableMemoryServers: tier2, mcpServers: mcp.length },
  schedules: sched,
  agents: agents.map(({ _weeks, memoryFiles, ...a }) => ({ ...a, memoryFilesTouched: memoryFiles.length })),
  messagesRead: { yours: yourMsgs.length, note: 'your messages are read on this computer to find fixes after agent runs; only counts and dates are saved. agents[].trust.decisionCandidates keeps short sentences from the agents\' own replies for Claude to judge.' },
  decisionsFile: DECISIONS || null,
  parallel: { daysWithParallelSessions: parallelDays.size, subagentRuns, worktreeSessions: worktrees, sharedMemoryBetweenAgents: sharedMemory },
  levels: L,
  current,
  pilots,
};
const json = JSON.stringify(result, null, 2);
if (OUT) { fs.mkdirSync(path.dirname(path.resolve(OUT)), { recursive: true }); fs.writeFileSync(OUT, json); console.log(`wrote ${OUT}: level ${current}, pilots ${pilots.join(', ') || 'none'} (${main.length} sessions, ${files.length} log files)`); }
else console.log(json);
