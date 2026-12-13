#!/usr/bin/env node
// render.mjs - draws the AI agent levels page (the 5-step staircase, the memory strip,
// "today" and "next level") from a spec, as one standalone HTML file.
// Usage: node render.mjs <spec.json> <out.html>
// The 5 level texts and the memory strip are fixed here, so every check is comparable.
// The spec carries only what is about this person: see ../references/example-spec.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const [specPath, outPath] = process.argv.slice(2);
if (!specPath || !outPath) { console.error('usage: node render.mjs <spec.json> <out.html>'); process.exit(2); }
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const LEVELS = [
  ['1. One-off questions', 'You ask Claude or ChatGPT one thing at a time. The context has to be explained again every time.'],
  ['2. Shared skills and memory', 'Recurring work is written down as skills. Agents draw on a memory that keeps itself up to date.'],
  ['3. Scheduled agents', 'An agent does recurring work by itself on a schedule: checks email, fills in sheets, drafts messages.'],
  ['4. Departments with autonomous agents', 'Each department has an agent with a written spec and a metric. Where its quality is proven, no one approves its work.'],
  ['5. AI-native company', 'Departments share one memory and work in parallel. Agent costs are compared with the salaries of the people whose work they do.'],
];
const MEMORY = [
  ['', 'No shared memory'],
  ['Memory tier I:', 'notes, an index and a log your agents read and update (Karpathy\'s LLM Wiki)'],
  ['Memory tier II:', 'one searchable memory all departments share (GBrain)'],
];

const current = Number(spec.current);
if (!(current >= 0 && current <= 5)) throw new Error('spec.current must be 0-5');
const steps = spec.steps || {};
const tier = Math.max(0, Math.min(2, Number(spec.memoryTier) || 0));
const title = spec.title || (spec.name ? `How far ${spec.name} has come with AI agents` : 'How far you have come with AI agents');
const subtitle = spec.subtitle || 'A level counts once it is how you work most weeks. If it happened once, or only as a test, it is a pilot.';

const card = ([h, d], i) => {
  const n = i + 1;
  const st = steps[n] || {};
  const pilot = !!st.pilot && n > current;
  const kind = n < current ? 'reached' : n === current ? 'current' : pilot ? 'pilot' : n === current + 1 ? 'next' : 'later';
  const label = st.label ? `<p class="lab">${esc(st.label)}</p>` : '';
  return `<li class="step ${kind}" style="--h:${188 + i * 18}px"><h2>${esc(h)}</h2><p>${esc(d)}</p>${label}</li>`;
};
const mem = MEMORY.map(([b, t], i) => `<div class="mem${i === tier ? ' on' : ''}${i === 1 ? ' wide' : ''}">${b ? `<b>${esc(b)}</b> ` : ''}${esc(t)}${i === tier ? '<span class="you">You are here</span>' : ''}</div>`).join('');
const box = (b, cls) => b ? `<section class="box ${cls}"><h3>${esc(b.title)}</h3>${(b.lines || []).map((l) => `<p>${esc(l)}</p>`).join('')}</section>` : '';
const checked = spec.checked ? `<p class="meta">${esc(spec.checked)}</p>` : '';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI agent levels</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Source+Serif+4:opsz,wght@8..60,400&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;
--bg:var(--color-bg,light-dark(#FAF9F5,#1F1E1D));--panel:var(--color-panel,light-dark(#FFFFFF,#262624));
--line:var(--color-border-line,light-dark(#E6E3DA,#3A3936));--ink:var(--color-fg,light-dark(#141413,#F5F4EE));
--muted:var(--color-fg-muted,light-dark(#5E5D58,#A9A69D));--soft:light-dark(#F0EEE6,#2E2D2A);
--sans:var(--font-anthropic-sans,'Inter',system-ui,-apple-system,'Segoe UI',sans-serif);
--serif:var(--font-anthropic-serif,'Source Serif 4',Georgia,serif)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 var(--sans);overflow-x:clip}
main{max-width:1240px;margin:0 auto;padding:40px max(4vw,16px) 48px}
h1{margin:0;font:400 clamp(30px,4vw,44px)/1.1 var(--serif);letter-spacing:-0.01em}
.sub{margin:10px 0 0;max-width:70ch;font-size:16px;color:var(--muted)}
.meta{margin:4px 0 0;font-size:14px;color:var(--muted)}
ol{list-style:none;margin:28px 0 0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;align-items:end}
.step{height:var(--h);padding:16px;border-radius:12px;background:var(--panel);border:1px solid var(--line);display:flex;flex-direction:column}
.step h2{margin:0;font-size:15px;font-weight:600;line-height:1.3}
.step p{margin:6px 0 0;font-size:14px;color:var(--muted)}
.step .lab{margin-top:auto;padding-top:8px;font-weight:600;color:var(--ink)}
.reached{background:var(--soft)}
.current{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.current p,.current .lab{color:var(--bg)}
.pilot{border:1.5px dashed var(--muted)}
.next{border:1.5px solid var(--ink)}
.strip{margin-top:8px;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
.mem{padding:10px 14px;border-radius:12px;border:1px solid var(--line);font-size:14px;color:var(--muted);display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px}
.mem b{font-weight:600;color:var(--ink)}
.mem.wide{grid-column:span 3}
.mem.on{border:1.5px solid var(--ink);color:var(--ink)}
.you{margin-left:auto;font-size:13px;font-weight:600;color:var(--ink)}
.boxes{margin-top:16px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.box{padding:16px 20px;border-radius:12px;background:var(--panel);border:1px solid var(--line)}
.box.nx{border:1.5px solid var(--ink)}
.box h3{margin:0 0 6px;font-size:16px;font-weight:600}
.box p{margin:4px 0 0;font-size:15px;color:var(--muted)}
.foot{margin:20px 0 0;font-size:13px;color:var(--muted)}
@media(max-width:860px){
ol{grid-template-columns:minmax(0,1fr)}
.step{height:auto}
.strip,.boxes{grid-template-columns:minmax(0,1fr)}
.mem.wide{grid-column:auto}
}
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<p class="sub">${esc(subtitle)}</p>
${checked}
<ol>${LEVELS.map(card).join('')}</ol>
<div class="strip">${mem}</div>
<div class="boxes">${box(spec.today, 'td')}${box(spec.next, 'nx')}</div>
<p class="foot">Levels from Kenshi Arasaki's AI agent departments model. Read from your own ${esc(spec.tools || 'AI tool')} logs, on your computer.</p>
</main>
</body>
</html>
`;
mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
writeFileSync(outPath, html, 'utf8');
console.log(`wrote ${outPath} (level ${current}, memory tier ${tier})`);
