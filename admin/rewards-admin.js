/* Admin → Viora Points. Every change is checked and audit-logged by viora-auth; this only calls its admin routes. */
(() => {
  const root = document.getElementById('rewards-admin'), tab = document.querySelector('#nav button[data-view="rewards"]');
  if (!root || !tab) return;
  root.innerHTML = `
    <article class="card"><div class="card-head"><h3>Find a user</h3></div><div class="card-body">
      <form class="toolbar" data-f="find"><input class="input" name="email" type="email" placeholder="User’s email" aria-label="User’s email" required><button class="btn primary" type="submit">Open</button></form>
      <p class="subtle" data-out="find" role="status"></p></div></article>
    <div data-user hidden>
      <article class="card"><div class="card-head"><h3 data-t="email"></h3></div><div class="card-body"><p data-t="summary"></p><ul data-t="ledger"></ul></div></article>
      <article class="card"><div class="card-head"><h3>Gift points</h3><span class="subtle">Use a minus number to remove</span></div><div class="card-body">
        <form class="toolbar" data-f="points"><input class="input" name="amount" type="number" min="-1000000" max="1000000" step="1" placeholder="Points" aria-label="Points" required><input class="input" name="reason" maxlength="120" placeholder="Reason (the user sees it)" aria-label="Reason"><button class="btn primary" type="submit">Apply</button></form>
        <p class="subtle" data-out="points" role="status"></p></div></article>
      <article class="card"><div class="card-head"><h3>Gift credits</h3><span class="subtle">Credits pay for AI use; they are separate from points</span></div><div class="card-body">
        <form class="toolbar" data-f="credits"><input class="input" name="amount" type="number" min="1" max="1000000" step="1" placeholder="Credits" aria-label="Credits" required><input class="input" name="reason" maxlength="200" placeholder="Reason" aria-label="Reason"><button class="btn primary" type="submit">Gift credits</button></form>
        <p class="subtle" data-out="credits" role="status"></p></div></article>
    </div>
    <article class="card"><div class="card-head"><h3>What missions and invites pay</h3></div><div class="card-body">
      <form data-f="config"><div data-t="config">Loading…</div><button class="btn primary" type="submit">Save</button></form>
      <p class="subtle" data-out="config" role="status"></p></div></article>`;
  const $ = s => root.querySelector(s), form = n => $(`[data-f="${n}"]`), out = n => $(`[data-out="${n}"]`);
  const el = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
  let email = '', defs = [];

  const API = 'https://viora-auth-website.onrender.com';
  const token = () => { try { return sessionStorage.getItem('viora_admin_session') || JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  async function api(path, options = {}) {
    const res = await fetch(API + path, { ...options, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed (HTTP ' + res.status + ').');
    return data;
  }

  function show(r) {
    $('[data-user]').hidden = false;
    $('[data-t="email"]').textContent = email;
    $('[data-t="summary"]').textContent = `${r.points.toLocaleString()} points · ${r.streak}-day streak · invited friends: ${r.referral.count} · ${r.claimed ? 'free year claimed' : 'free year not claimed'}`;
    $('[data-t="ledger"]').replaceChildren(...r.ledger.map(e => el('li', `${new Date(e.at).toLocaleString()} — ${e.points > 0 ? '+' : ''}${e.points} — ${e.why}`)));
  }
  async function run(name, job) {
    const f = form(name), button = f.querySelector('button'), box = out(name);
    button.disabled = true; box.textContent = 'Working…';
    try { box.textContent = await job(new FormData(f)) || ''; } catch (e) { box.textContent = e.message; }
    finally { button.disabled = false; }
  }
  const on = (name, job) => form(name).addEventListener('submit', e => { e.preventDefault(); run(name, job); });
  on('find', async data => {
    const who = String(data.get('email')).trim().toLowerCase();
    $('[data-user]').hidden = true;
    const d = await api('/api/admin/rewards/user?email=' + encodeURIComponent(who));
    email = d.email; show(d.rewards);
  });
  on('points', async data => {
    const amount = Number(data.get('amount'));
    if (!confirm(`${amount > 0 ? 'Gift' : 'Remove'} ${Math.abs(amount).toLocaleString()} points ${amount > 0 ? 'to' : 'from'} ${email}?`)) return '';
    const d = await api('/api/admin/rewards/adjust', { method: 'POST', body: JSON.stringify({ email, amount, reason: data.get('reason') }) });
    show(d.rewards); form('points').reset(); return 'Saved. New balance: ' + d.rewards.points.toLocaleString() + ' points.';
  });
  on('credits', async data => {
    const amount = Number(data.get('amount'));
    if (!confirm(`Gift ${amount.toLocaleString()} credits to ${email}?`)) return '';
    await api('/api/admin/credits/adjust', { method: 'POST', body: JSON.stringify({ email, action: 'grant', amount, reason: data.get('reason') || 'Gift from admin' }) });
    form('credits').reset(); return amount.toLocaleString() + ' credits gifted.';
  });

  const field = (label, name, value, max) => { const l = el('label', label + ' '), i = el('input'); Object.assign(i, { className: 'input', type: 'number', name, value, min: 0, max, step: 1, required: true }); l.append(i); return l; };
  function drawConfig(config) {
    const rows = defs.map(m => {
      const row = el('div'); row.className = 'toolbar';
      const toggle = el('label'), box = el('input'); box.type = 'checkbox'; box.name = 'on:' + m.id; box.checked = config.missions[m.id].on;
      toggle.append(box, ` ${m.title} (${m.kind === 'daily' ? 'daily' : 'one time'})`);
      row.append(toggle, field('Points', 'points:' + m.id, config.missions[m.id].points, 1000));
      return row;
    });
    const invites = el('div'); invites.className = 'toolbar';
    invites.append(field('Invite points (each side)', 'referralPoints', config.referralPoints, 1000), field('Max rewarded invites per user', 'referralCap', config.referralCap, 10000));
    $('[data-t="config"]').replaceChildren(...rows, invites);
  }
  async function loadConfig() {
    try { const d = await api('/api/admin/rewards/config'); defs = d.missions; drawConfig(d.config); out('config').textContent = ''; }
    catch (e) { $('[data-t="config"]').textContent = ''; out('config').textContent = e.message; }
  }
  on('config', async data => {
    if (!defs.length) { await loadConfig(); return ''; }
    const body = { referralPoints: Number(data.get('referralPoints')), referralCap: Number(data.get('referralCap')),
      missions: Object.fromEntries(defs.map(m => [m.id, { points: Number(data.get('points:' + m.id)), on: data.has('on:' + m.id) }])) };
    const d = await api('/api/admin/rewards/config', { method: 'POST', body: JSON.stringify(body) });
    drawConfig(d.config); return 'Saved.';
  });
  tab.addEventListener('click', loadConfig);
  if (location.hash === '#rewards') addEventListener('load', () => tab.click());
})();
