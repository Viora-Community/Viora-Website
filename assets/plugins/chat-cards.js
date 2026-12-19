/* Chat cards for plugin activity (classic script; app.html calls VioraPlugins.cardsHtml for each assistant message).
   Cards show what really happened: the data a plugin returned, a Connect button when an app is not connected, or the exact change waiting
   for the person's confirmation. Everything from a plugin is untrusted text and is HTML-escaped here. */
(() => {
  const API = 'https://viora-auth-website.onrender.com';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  // Confirmation outcomes survive a reload, so an answered request never offers Confirm again.
  const STORE = 'viora_plugin_confirmations';
  const done = new Map((() => { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } })()); // confirmation token -> { ok, data, error, cancelled }
  const remember = (t, result) => {
    done.set(t, result);
    try { localStorage.setItem(STORE, JSON.stringify([...done].slice(-30))); } catch { /* storage blocked or full */ }
  };
  const token = () => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  // GitHub mark (Octicons-style path, drawn in currentColor so it follows light and dark themes).
  const GH_MARK = '<svg class="plc-ghmark" viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
  const isGh = c => c && (c.plugin === 'github' || /^github$/i.test(c.pluginName || ''));
  const link = (u, t) => /^https:\/\//i.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : esc(t);

  if (!document.getElementById('plc-style')) {
    const css = document.createElement('style'); css.id = 'plc-style';
    css.textContent = `.plc{--plc-accent:var(--accent,#7a58ff);--plc-line:var(--line,#322a44);--plc-muted:var(--muted,#a49bb8);--plc-ok:#5fcfa8;--plc-bad:#ff8299;--plc-warn:#ffab5b;margin:10px 0;border:1px solid var(--plc-line);border-radius:16px;background:var(--ink-2,#1d1929);overflow:hidden;font-size:13.5px;line-height:1.45}
:root[data-theme="light"] .plc{--plc-ok:#127a5a;--plc-bad:#c22f4e;--plc-warn:#9a5b08}
.plc>summary,.plc>header{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:11px 14px;list-style:none;font-weight:600}.plc>summary{cursor:pointer}
.plc>summary::-webkit-details-marker{display:none}.plc small{color:var(--plc-muted);font-weight:500}
.plc>summary>small,.plc>header>small{padding:2px 10px;border-radius:99px;border:1px solid color-mix(in srgb,currentColor 30%,transparent);background:color-mix(in srgb,currentColor 8%,transparent);font-size:12px;font-weight:600;white-space:nowrap}
.plc-body{padding:4px 14px 12px;overflow-x:auto}.plc table{border-collapse:collapse;width:100%;font-size:13px}
.plc th,.plc td{padding:7px 8px;text-align:left;border-bottom:1px solid var(--plc-line);vertical-align:top;overflow-wrap:anywhere}
.plc th{color:var(--plc-muted);font-weight:600;font-size:12px}.plc a{color:var(--accent-ink,var(--plc-accent))}.plc pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto;margin:6px 0;padding:10px;border-radius:10px;background:color-mix(in srgb,var(--plc-muted) 12%,transparent);font-size:12.5px}
.plc small.plc-ok,.plc-ok{color:var(--plc-ok)}.plc small.plc-bad,.plc-bad{color:var(--plc-bad)}.plc small.plc-warn,.plc-warn{color:var(--plc-warn)}
.plc-act{display:flex;gap:8px;flex-wrap:wrap;padding:0 14px 12px}.plc-btn{min-height:40px;padding:0 16px;border-radius:11px;border:1px solid var(--plc-line);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}
.plc-btn.p{background:var(--plc-accent);border-color:transparent;color:var(--on-accent,#fff)}.plc-btn.d{border-color:var(--plc-bad);color:var(--plc-bad)}.plc-type{display:grid;gap:5px;width:100%;overflow-wrap:anywhere}.plc-type input{min-height:40px;padding:0 12px;border-radius:11px;border:1px solid var(--plc-line);background:transparent;color:inherit;font:inherit}.plc-type input[aria-invalid]{border-color:var(--plc-bad)}.plc-btn[disabled]{opacity:.55;cursor:not-allowed}.plc-sum{padding:0 14px 10px;overflow-wrap:anywhere}
.plc-kv{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:6px 0}.plc-kv dt{color:var(--plc-muted)}.plc-kv dd{margin:0;overflow-wrap:anywhere}
.plc-repos{display:grid;gap:8px;margin:0;padding:0;list-style:none}
.plc .plc-repos li{display:flex;gap:10px;align-items:center;justify-content:space-between;margin:0;padding:10px 13px;border:1px solid var(--plc-line);border-radius:13px}
.plc .plc-repos li:hover{border-color:color-mix(in srgb,var(--plc-accent) 45%,transparent);background:color-mix(in srgb,var(--plc-accent) 8%,transparent)}
.plc-repo{min-width:0;display:grid;gap:2px;overflow-wrap:anywhere}.plc .plc-repo a,.plc-repo b{font-weight:600;color:inherit;text-decoration:none}.plc .plc-repo a:hover{color:var(--accent-ink,var(--plc-accent))}
.plc-tag{flex:none;padding:2px 9px;border-radius:99px;border:1px solid var(--plc-line);color:var(--plc-muted);font-size:12px;font-weight:600}
.plc-more>summary{cursor:pointer;margin:10px 0 2px;color:var(--accent-ink,var(--plc-accent));font-weight:600}.plc-more>.plc-repos{margin-top:8px}
.plc-gh{--plc-accent:#2ea043;--plc-line:color-mix(in srgb,#8b949e 32%,transparent);position:relative;background:linear-gradient(180deg,#161b22 0%,#0d1117 100%);color:#e6edf3;border-color:color-mix(in srgb,#8957e5 38%,#30363d);box-shadow:0 0 0 1px rgba(137,87,229,.08),0 10px 30px -12px rgba(137,87,229,.45),0 0 28px -14px rgba(46,160,67,.55)}
.plc-gh::before{content:"";position:absolute;inset:0 0 auto 0;height:2px;background:linear-gradient(90deg,#2ea043,#8957e5,#58a6ff);opacity:.9}
:root[data-theme="light"] .plc-gh{background:linear-gradient(180deg,#fff 0%,#f6f8fa 100%);color:#1f2328;--plc-line:#d0d7de;border-color:#d0d7de;box-shadow:0 8px 24px -14px rgba(31,35,40,.35)}
.plc-gh{--plc-muted:#8b949e;--plc-ok:#3fb950;--plc-bad:#ff7b72;--plc-warn:#e3b341}
:root[data-theme="light"] .plc-gh{--plc-muted:#59636e;--plc-ok:#1a7f37;--plc-bad:#cf222e;--plc-warn:#9a6700}
.plc-gh a{color:#58a6ff}:root[data-theme="light"] .plc-gh a{color:#0969da}
.plc-ttl{display:inline-flex;align-items:center;gap:10px;min-width:0}.plc-ttl>span{min-width:0;overflow-wrap:anywhere}
.plc-ghmark{flex:none;width:22px;height:22px;padding:5px;box-sizing:content-box;border-radius:11px;background:#fff;color:#0d1117;box-shadow:0 0 0 1px rgba(255,255,255,.12),0 4px 14px -4px rgba(137,87,229,.7)}
:root[data-theme="light"] .plc-ghmark{background:#0d1117;color:#fff}
.plc-gh .plc-lead{display:block;font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--plc-muted);font-weight:700}
.plc-gh .plc-sum{margin:2px 14px 12px;padding:11px 13px;border-radius:12px;border:1px solid var(--plc-line);border-left:3px solid #8957e5;background:color-mix(in srgb,#8957e5 9%,transparent)}
.plc-gh .plc-btn{border-radius:8px;border-color:color-mix(in srgb,#8b949e 45%,transparent);transition:transform .12s,box-shadow .12s,background .12s}
.plc-gh .plc-btn:hover:not([disabled]){transform:translateY(-1px);background:color-mix(in srgb,#8b949e 14%,transparent)}
.plc-gh .plc-btn.p{background:#238636;border-color:rgba(240,246,252,.15);color:#fff;box-shadow:0 6px 16px -8px rgba(46,160,67,.9)}
.plc-gh .plc-btn.p:hover:not([disabled]){background:#2ea043}
.plc-gh .plc-btn.d{background:transparent;border-color:#f85149;color:#ff7b72}
.plc-gh .plc-btn .plc-ghmark{width:16px;height:16px;padding:0;margin-right:8px;vertical-align:-3px;background:none;box-shadow:none;color:currentColor;border-radius:0}
.plc-gh .plc-btn{display:inline-flex;align-items:center}
.plc a.plc-btn{display:inline-flex;align-items:center;text-decoration:none}.plc a.plc-btn.p{color:var(--on-accent,#fff)}.plc-gh a.plc-btn.p{color:#fff}
.plc-note{display:flex;gap:9px;align-items:baseline;margin:6px 2px;color:var(--muted,#a49bb8);font-size:13.5px;line-height:1.45;overflow-wrap:anywhere}.plc-note::before{content:"";flex:none;width:7px;height:7px;border-radius:50%;background:var(--accent,#7a58ff);transform:translateY(-1px)}
.plc-pr{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:10px 0 2px}.plc-pr .plc-btn{min-height:38px}
.plc-gh .plc-safe{display:flex;align-items:center;gap:7px;padding:0 14px 12px;color:var(--plc-muted);font-size:12px}
.plc-gh .plc-safe::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--plc-ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--plc-ok) 25%,transparent)}
.plc-gh>summary>small,.plc-gh>header>small{border-radius:6px}
.plc-gh .plc-repos li{background:color-mix(in srgb,#8b949e 6%,transparent)}
.plc-gh .plc-repo b::before{content:"";display:inline-block;width:14px;height:14px;margin-right:7px;vertical-align:-2px;background:currentColor;opacity:.7;-webkit-mask:var(--plc-repo-ico) center/contain no-repeat;mask:var(--plc-repo-ico) center/contain no-repeat}
.plc-gh{--plc-repo-ico:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.5 2.5 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.5 2.5 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.25.25 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z'/%3E%3C/svg%3E")}
@media (prefers-reduced-motion:reduce){.plc-gh .plc-btn{transition:none}}
.plc.shk{--violet:#5b45f0;--ink:#13142b;--slate:#575a75;--line:#e5e6f0;--grad:linear-gradient(120deg,#6a43f4,#3d63f5 70%,#2f7cf6);--accent-ink:#5b45f0;color-scheme:light;container-type:inline-size;background:#fff;color:var(--ink);border-color:var(--line);border-radius:20px;box-shadow:0 2px 4px rgba(30,27,75,.04),0 24px 48px -24px rgba(55,48,163,.28);font-family:Schibsted,system-ui,sans-serif;text-align:left}
.shk>header{display:flex;align-items:center;gap:12px;padding:16px 18px 12px}
.shk-title{flex:1;min-width:0;overflow-wrap:anywhere;font-size:17px;font-weight:720;letter-spacing:-.02em}
.shk-lens{position:relative;display:grid;place-items:center;flex:none;width:34px;height:34px;color:var(--violet)}
.shk-lens.on::before{content:"";position:absolute;inset:0;border-radius:50%;background:conic-gradient(transparent 15%,rgba(47,124,246,.25) 55%,#6a43f4);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));mask:radial-gradient(farthest-side,transparent calc(100% - 3px),#000 calc(100% - 2.5px));animation:shk-spin 1.1s linear infinite}
@keyframes shk-spin{to{transform:rotate(1turn)}}
.shk .shk-pill{flex:none;padding:2px 9px;border-radius:20px;border:1px solid var(--line);background:#f6f7fb;color:var(--slate);font-size:12px;font-weight:600;white-space:nowrap}
.shk .shk-busy,.shk .shk-ok{background:#eef0ff;color:#3f2bd0;border-color:#d8d6fd}.shk .shk-warn{background:#fff8ec;color:#8a5200;border-color:#f6dfb4}.shk .shk-bad{background:#fff0f1;color:#b4232f;border-color:#f5c9cd}
.shk-body{padding:0 18px 18px}.shk p{margin:0}
.shk-bar{height:4px;border-radius:4px;background:#ecedf6;overflow:hidden}.shk-bar i{display:block;height:100%;border-radius:4px;background:var(--grad);transition:width .6s}
.shk-bar.wait i{width:30%;animation:shk-slide 1.4s ease-in-out infinite}
@keyframes shk-slide{from{transform:translateX(-100%)}to{transform:translateX(340%)}}
.shk p.shk-stat{margin-top:8px;color:var(--slate);font-size:13px;font-variant-numeric:tabular-nums}
.shk-field{display:grid;grid-template-columns:repeat(auto-fill,minmax(11px,1fr));justify-items:center;row-gap:5px;margin-top:14px}
.shk-field i{width:5px;height:5px;border-radius:50%;background:#dcddea}.shk-field i.seen{background:#aeb1c8}.shk-field i.hit{background:var(--violet);transform:scale(1.7);box-shadow:0 0 0 3px rgba(91,69,240,.16)}
.shk .shk-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,210px),1fr));gap:10px;max-height:320px;overflow:auto;list-style:none;margin:14px 0 0;padding:1px}
.shk .shk-tiles li{display:flex;align-items:center;gap:12px;min-width:0;margin:0;padding:12px;border:1px solid var(--line);border-radius:14px;background:#fff;box-shadow:0 1px 2px rgba(30,27,75,.04)}
.shk .shk-tiles li:hover{border-color:#c9c2fa}
.shk-icon{display:grid;place-items:center;flex:none;width:36px;height:36px;border-radius:10px;border:1px solid var(--line);background:#f6f7fb;color:var(--violet);font-style:normal;font-weight:700;font-size:15px}
.shk-tiles span{min-width:0;display:grid}.shk-tiles b{font-size:14px;line-height:1.3;overflow-wrap:anywhere}.shk .shk-tiles a{color:var(--ink);text-decoration:none}.shk .shk-tiles a:hover{color:var(--violet)}
.shk .shk-tiles small{color:var(--slate);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.shk p.shk-empty{margin-top:12px;padding:20px;border:1px dashed #d5d6e8;border-radius:14px;color:var(--slate);text-align:center}
.shk p.shk-error{margin-top:10px;color:#b4232f}
@media (prefers-reduced-motion:reduce){.shk-lens.on::before,.shk-bar.wait i{animation:none}.shk-bar i{transition:none}}`;
    const here = document.currentScript?.src;
    if (here) css.textContent += [['latin', 'U+0000-00FF,U+2000-206F,U+20AC,U+2122'], ['latin-ext', 'U+0100-024F,U+1E00-1EFF']].map(([set, range]) => `@font-face{font-family:Schibsted;src:url("${new URL(`fonts/schibsted-grotesk-${set}-wght-normal.woff2`, here).href}") format("woff2");font-weight:400 900;font-display:swap;unicode-range:${range}}`).join('');
    document.head.append(css);
  }

  // Repository lists get their own rows, like the GitHub plugin page, instead of the generic table.
  function reposHtml({ repositories: repos, total }) {
    const row = r => {
      const meta = [r.commits ? `${r.commits >= 100 ? '100+' : r.commits} commit${r.commits === 1 ? '' : 's'}` : '', r.language, r.stars > 0 ? `★ ${r.stars}` : ''].filter(Boolean).join(' · ');
      return `<li><span class="plc-repo"><b>${link(r.url, r.full_name)}</b>${r.description ? `<small>${esc(clip(r.description, 120))}</small>` : ''}${meta ? `<small>${esc(meta)}</small>` : ''}</span><span class="plc-tag">${r.private ? 'Private' : 'Public'}</span></li>`;
    };
    const list = items => `<ul class="plc-repos">${items.map(row).join('')}</ul>`;
    const count = total ?? repos.length, rest = repos.slice(6);
    return `<p><small>${esc(count)} ${count === 1 ? 'repository' : 'repositories'}${count > repos.length ? `, showing ${repos.length}` : ''}</small></p>${list(repos.slice(0, 6))}${rest.length ? `<details class="plc-more"><summary>Show ${rest.length} more</summary>${list(rest)}</details>` : ''}`;
  }

  // A commit or a new pull request ends in one clear button to the pull request, or an honest note that none was opened.
  const prButton = (url, text) => /^https:\/\//i.test(url || '') ? `<div class="plc-pr"><a class="plc-btn p" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${GH_MARK}${esc(text)}</a></div>` : '';
  function commitHtml(d) {
    const files = Number(d.files_changed) || 0;
    const rows = `<dl class="plc-kv"><dt>Branch</dt><dd>${esc(d.branch)}</dd><dt>Commit</dt><dd>${link(d.url, d.commit)}</dd><dt>Files changed</dt><dd>${files}</dd></dl>`;
    if (d.pull_request_url) return rows + prButton(d.pull_request_url, 'View pull request');
    if (d.pull_request_error) return rows + `<p class="plc-warn">The commit was saved, but the pull request was not opened: ${esc(clip(d.pull_request_error, 240))}</p>`;
    return rows + '<p><small>No pull request was opened for this commit.</small></p>';
  }

  function dataHtml(data) {
    if (data === null || typeof data !== 'object') return `<p>${esc(clip(data, 300))}</p>`;
    if (typeof data.branch === 'string' && typeof data.commit === 'string') return commitHtml(data);
    if (Number.isInteger(data.number) && data.url && 'draft' in data && Object.keys(data).length === 4) return `<p><b>#${esc(data.number)}</b> ${esc(clip(data.title, 160))}${data.draft ? ' <small>draft</small>' : ''}</p>${prButton(data.url, 'View pull request')}`;
    if (Array.isArray(data.matches) && data.matches.length && data.matches[0]?.full_name) return reposHtml({ repositories: data.matches, total: data.total });
    if (Array.isArray(data.repositories) && data.repositories.length) return reposHtml(data);
    let html = '', scalars = '';
    for (const [key, value] of Object.entries(data)) {
      const label = esc(key.replace(/_/g, ' '));
      if (Array.isArray(value)) {
        if (!value.length) { scalars += `<dt>${label}</dt><dd>none</dd>`; continue; }
        if (typeof value[0] === 'object' && value[0] !== null) {
          const cols = Object.keys(value[0]).filter(k => value.some(r => r[k] !== null && typeof r[k] !== 'object' || (r[k] && typeof r[k] === 'object' && 'login' in r[k]))).slice(0, 6);
          html += `<table><caption class="plc-sr" style="text-align:left;color:var(--muted)">${label} (${value.length})</caption><thead><tr>${cols.map(c => `<th scope="col">${esc(c.replace(/_/g, ' '))}</th>`).join('')}</tr></thead><tbody>${value.slice(0, 25).map(r => `<tr>${cols.map(c => { const v = r[c]; return `<td>${c === 'url' ? link(v, 'open') : esc(clip(v && typeof v === 'object' ? v.login ?? '' : v, 160))}</td>`; }).join('')}</tr>`).join('')}</tbody></table>${value.length > 25 ? `<p><small>Showing 25 of ${value.length}.</small></p>` : ''}`;
        } else html += `<p><b>${label}:</b> ${esc(clip(value.join(', '), 400))}</p>`;
      } else if (typeof value === 'string' && (value.length > 160 || value.includes('\n'))) html += `<p><b>${label}</b></p><pre>${esc(clip(value, 3000))}</pre>`;
      else if (value && typeof value === 'object') scalars += `<dt>${label}</dt><dd>${esc(clip(value.login ?? JSON.stringify(value), 200))}</dd>`;
      else scalars += `<dt>${label}</dt><dd>${/url$/.test(key) ? link(value, 'open') : esc(clip(value, 200))}</dd>`;
    }
    return (scalars ? `<dl class="plc-kv">${scalars}</dl>` : '') + html;
  }

  // Sherlock: the same card while the search runs and after it ends, in the look of the Sherlock website.
  function sherlockHtml(c, live) {
    const d = c.data || c.progress || {};
    const running = c.status === 'running', failed = c.status === 'error';
    const found = Array.isArray(d.found) ? d.found : [];
    const total = Number(d.total) || 0, checked = Math.min(Number(d.checked) || 0, total);
    const searching = running && live, partial = c.status === 'ok' && d.complete === false;
    const badge = searching ? '<small class="shk-pill shk-busy">searching</small>' : running ? '<small class="shk-pill shk-warn">stopped</small>' : failed ? '<small class="shk-pill shk-bad">✕ failed</small>' : partial ? '<small class="shk-pill shk-warn">partial</small>' : '<small class="shk-pill shk-ok">✓ done</small>';
    const stat = total ? `${checked} of ${total} sites checked · ${found.length} found` : searching ? 'Starting the search. The first one can take a minute while the service wakes up.' : '';
    const bar = total ? `<div class="shk-bar" role="progressbar" aria-label="Sites checked" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${checked}"><i style="width:${Math.round(checked / total * 100)}%"></i></div>` : searching ? '<div class="shk-bar wait"><i></i></div>' : '';
    // One dot per site, like the website. Only the totals are known here, so matches lead, then other checked sites.
    const dots = total && running ? `<div class="shk-field" aria-hidden="true">${Array.from({ length: Math.min(total, 600) }, (_, n) => n < found.length ? '<i class="hit"></i>' : n < checked ? '<i class="seen"></i>' : '<i></i>').join('')}</div>` : '';
    const tile = f => {
      const url = String(f.url || '');
      return `<li><i class="shk-icon" aria-hidden="true">${esc(String(f.site || '?').charAt(0).toUpperCase())}</i><span><b>${link(url, f.site)}</b><small>${esc(clip(url.replace(/^https?:\/\/(www\.)?/i, ''), 60))}</small></span></li>`;
    };
    // While running, the newest matches are on top so they can be watched arriving.
    const list = searching ? found.slice(-6).reverse() : found;
    const lens = `<span class="shk-lens${searching ? ' on' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg></span>`;
    return `<div class="plc shk"><header>${lens}<span class="shk-title">Sherlock${d.username ? ` · @${esc(d.username)}` : ''}</span>${badge}</header><div class="shk-body">${bar}${stat ? `<p class="shk-stat">${esc(stat)}</p>` : ''}${dots}${list.length ? `<ul class="shk-tiles">${list.map(tile).join('')}</ul>` : c.status === 'ok' ? '<p class="shk-empty">No profiles found.</p>' : ''}${searching && found.length > list.length ? `<p class="shk-stat">+ ${found.length - list.length} more</p>` : ''}${failed ? `<p class="shk-error">${esc(c.error?.message || 'That failed.')}</p>` : ''}</div></div>`;
  }

  function cardHtml(c, i, live) {
    if (c.status === 'note') return `<p class="plc-note">${esc(clip(c.text, 200))}</p>`; // a live progress line from Viora, between the cards
    if (c.plugin === 'sherlock' && (c.status === 'ok' && !c.dataOmitted || c.status === 'error' && c.progress || c.status === 'running')) return sherlockHtml(c, live);
    const gh = isGh(c), K = gh ? 'plc plc-gh' : 'plc';
    const head = gh ? `<span class="plc-ttl">${GH_MARK}<span>${esc(c.pluginName || 'GitHub')} · ${esc(c.title || c.action)}</span></span>` : `${esc(c.pluginName || c.plugin)} · ${esc(c.title || c.action)}`;
    const wrapHead = h => gh ? h : `<span>${h}</span>`;
    if (c.status === 'ok') return `<details class="${K}"${c.dataOmitted ? '' : ' open'}><summary>${wrapHead(head)}<small class="plc-ok">✓ done</small></summary><div class="plc-body">${c.dataOmitted ? '<p>The result was too large to show here. Viora read it.</p>' : dataHtml(c.data)}</div></details>`;
    if (c.status === 'error') return `<div class="${K}"><header>${wrapHead(head)}<small class="plc-bad">✕ failed</small></header><div class="plc-sum plc-bad">${esc(c.error?.message || 'That failed.')}</div></div>`;
    if (c.status === 'not_connected') return `<div class="${K}"><header>${wrapHead(gh ? `<span class="plc-ttl">${GH_MARK}<span>${esc(c.pluginName || 'GitHub')}</span></span>` : esc(c.pluginName))}<small class="plc-warn">${c.reconnect ? 'needs reconnecting' : 'not connected'}</small></header><div class="plc-act"><button class="plc-btn p" type="button" data-plc-connect="${esc(c.plugin)}">${gh ? GH_MARK : ''}${c.reconnect ? 'Reconnect' : 'Connect'} ${esc(c.pluginName)}</button><a class="plc-btn" href="plugins/" style="text-decoration:none;display:inline-flex;align-items:center">All plugins</a></div></div>`;
    if (c.status === 'needs_confirmation') {
      const t = c.confirmation.token, r = done.get(t);
      if (r) return `<div class="${K}"><header>${wrapHead(head)}<small class="${r.ok ? 'plc-ok' : r.cancelled ? 'plc-warn' : 'plc-bad'}">${r.ok ? '✓ done' : r.cancelled ? 'cancelled' : '✕ failed'}</small></header><div class="plc-sum">${esc(c.confirmation.summary)}</div><div class="plc-body">${r.ok ? dataHtml(r.data) : `<span class="plc-bad">${esc(r.error?.message || 'That failed.')}</span>`}</div></div>`;
      const expired = c.at && Date.now() - c.at > 9.5 * 60e3;
      return `<div class="${K}"><header>${wrapHead(head)}<small class="plc-warn">waiting for you</small></header><div class="plc-sum">${gh ? '<span class="plc-lead">Viora wants to</span>' : ''}<b>${esc(c.confirmation.summary)}</b>${c.confirmation.preview ? `<details class="plc-more" open><summary>Review the code</summary><pre>${esc(c.confirmation.preview)}</pre></details>` : ''}</div><div class="plc-act">${expired ? '<span class="plc-bad">This request expired. Ask again to get a new one.</span>' : `${c.confirmation.requireText ? `<label class="plc-type">Type <b>${esc(c.confirmation.requireText)}</b> to approve<input type="text" data-plc-typed="${esc(c.confirmation.requireText)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : ''}<button class="plc-btn ${c.confirmation.requireText ? 'd' : 'p'}" type="button" data-plc-confirm="${esc(t)}">${c.confirmation.requireText ? 'Delete' : 'Confirm'}</button><button class="plc-btn" type="button" data-plc-cancel="${esc(t)}">Cancel</button>`}</div>${gh && !expired ? '<div class="plc-safe">Nothing changes on GitHub until you approve.</div>' : ''}</div>`;
    }
    return '';
  }

  window.VioraPlugins = {
    /** Adds a call to a message. Progress and the result of one search update the same card. */
    add(calls, call) {
      if (call.status === 'note') { if (call.text) calls.push({ status: 'note', text: String(call.text).slice(0, 200) }); return; }
      this.stamp(call);
      let at = -1;
      calls.forEach((p, n) => {
        if (p.plugin !== call.plugin) return;
        const id = p.progress?.search_id || p.data?.search_id, next = call.progress?.search_id || call.data?.search_id;
        if (p.status === 'running' || (p.data?.complete === false && (call.status === 'running' && call.action === 'get_search_results' || next && id === next))) at = n;
      });
      if (at < 0) { calls.push(call); return; }
      const old = calls[at], known = old.progress || old.data;
      if (call.status === 'running') call.progress = { ...known, ...call.progress };
      else if (call.status === 'error') call.progress = known;
      calls[at] = call;
    },
    stamp(call) { call.at = Date.now(); if (call.data && JSON.stringify(call.data).length > 20000) { delete call.data; call.dataOmitted = true; } return call; },
    cardsHtml: (calls, idx, live) => Array.isArray(calls) && calls.length ? `<div class="plc-wrap" data-plc="${idx}">${calls.map(c => cardHtml(c, idx, live)).join('')}</div>` : ''
  };

  document.addEventListener('click', async e => {
    const connect = e.target.closest?.('[data-plc-connect]');
    if (connect) {
      connect.disabled = true;
      try {
        const r = await fetch(`${API}/api/plugins/${encodeURIComponent(connect.dataset.plcConnect)}/connect`, { method: 'POST', headers: { Authorization: 'Bearer ' + token() } });
        const j = await r.json().catch(() => ({}));
        if (r.ok && /^https:\/\//i.test(j.url || '')) { location.href = j.url; return; }
        connect.insertAdjacentHTML('afterend', `<span class="plc-bad">${esc(j.error || 'Could not start the connection.')}</span>`);
      } catch { connect.insertAdjacentHTML('afterend', '<span class="plc-bad">Could not reach Viora.</span>'); }
      connect.disabled = false; return;
    }
    const ok = e.target.closest?.('[data-plc-confirm]'), no = e.target.closest?.('[data-plc-cancel]');
    const wrap = (ok || no)?.closest('.plc');
    if (no) { remember(no.dataset.plcCancel, { ok: false, cancelled: true, error: { message: 'Cancelled. Nothing was changed.' } }); wrap.querySelector('.plc-act')?.replaceChildren(); wrap.querySelector('header small').textContent = 'cancelled'; return; }
    if (ok) {
      const t = ok.dataset.plcConfirm, input = wrap.querySelector('[data-plc-typed]'), typed = input?.value.trim();
      if (input && typed !== input.dataset.plcTyped) { input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      wrap.querySelectorAll('.plc-btn').forEach(b => { b.disabled = true; });
      let out;
      try { const r = await fetch(`${API}/api/plugins/confirm`, { method: 'POST', headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t, typed }) }); out = await r.json().catch(() => ({})); }
      catch { out = { ok: false, unreachable: true, error: { message: 'Could not reach Viora. Nothing was confirmed; try again.' } }; }
      const result = out.ok ? { ok: true, data: out.data } : { ok: false, error: out.error || { message: out.message || 'That failed.' } };
      if (out.ok || (!out.unreachable && out.error?.code !== 'rate_limited')) remember(t, result);
      const holder = document.createElement('div'); holder.innerHTML = `<div class="plc"><div class="plc-body">${result.ok ? dataHtml(result.data) : `<span class="plc-bad">${esc(result.error.message)}</span>`}</div></div>`;
      wrap.querySelector('.plc-act')?.replaceChildren(); wrap.querySelector('header small').textContent = result.ok ? '✓ done' : '✕ failed';
      wrap.querySelector('header small').className = result.ok ? 'plc-ok' : 'plc-bad'; wrap.append(holder.firstChild.firstChild);
    }
  });
})();
