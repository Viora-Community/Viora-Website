/* Viora Shop page. The server decides every price and balance; this page only renders the catalog and sends item ids. */
(() => {
  'use strict';
  const { API, token, use } = window.VioraShop;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fmt = n => Number(n || 0).toLocaleString('en-US');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const POINT = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z"/></svg>';
  const TABS = ['credits', 'characters', 'themes', 'wallpapers', 'bubbles', 'fonts'];
  const wanted = location.hash.slice(1);
  const state = { view: null, tab: TABS.includes(wanted) ? wanted : 'credits', busy: false, item: null, requestId: '', draft: null };
  /** What a character can wear, in the order the customizer shows it. The server sends the actual options. */
  const GROUPS = [['hairStyle', 'Hair style'], ['hairColor', 'Hair colour'], ['eyeColor', 'Eyes'], ['outfit', 'Outfit'], ['accessory', 'Accessory'], ['expression', 'Expression'], ['aura', 'Aura']];
  const SAME = (a, b) => GROUPS.every(([key]) => (a?.[key] ?? null) === (b?.[key] ?? null));
  let toastTimer = 0;

  function toast(message, bad = false) {
    const el = $('#cz-toast');
    el.textContent = message;
    el.style.borderColor = bad ? '#e06a84' : '';
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
  }

  async function api(path, method = 'GET', body = null) {
    const headers = { Authorization: 'Bearer ' + token() };
    if (body) headers['Content-Type'] = 'application/json';
    const r = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }).catch(e => { if (e.name === 'AbortError') throw e; throw new Error('Can’t reach Viora right now. Check your connection and try again in a moment.'); });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401) { location.href = 'login.html'; throw new Error('Your session expired. Sign in again.'); }
    if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status, code: data.code });
    return data;
  }

  const find = id => TABS.flatMap(kind => state.view.catalog[kind] || []).find(item => item.id === id) || null;
  const owned = item => (state.view.owned[item.kind] || []).includes(item.id);
  const inUse = item => state.view.equipped[item.kind] === item.id;

  const lookOf = item => window.VioraAnime.lookOf(item, state.view.looks?.[item.id]);
  const draw = (item, look) => window.VioraAnime ? window.VioraAnime.render(look || lookOf(item), state.view.options || {}, { label: item.name }) : '';

  function art(item, large = false) {
    if (item.kind === 'characters') return `<div class="cz-hero-art cz-tilt${large ? ' large' : ''}">${draw(item)}</div>`;
    if (item.kind === 'credits') return `<div class="cz-amount">${fmt(item.credits)}<small>credits</small></div>`;
    if (item.kind === 'themes') {
      const v = item.vars || {};
      return `<div class="cz-theme-shot${large ? ' large' : ''}" style="--tb:${esc(v.bg)};--tp:${esc(v.panel)};--traised:${esc(v.raised)};--tl:${esc(v.line)};--tt:${esc(v.text)};--ta:${esc(v.accent)};--ta2:${esc(v.accent2)}"><div class="ths-side"><i></i><i></i><i></i><i></i></div><div class="ths-main"><div class="ths-bubble accent"></div><div class="ths-bubble"></div><div class="ths-bubble" style="width:64%"></div><span class="ths-dot"></span></div></div>`;
    }
    return `<div class="cz-sample ${esc(item.id)}"><span>How does this look?</span></div>`;
  }

  function actionButton(item) {
    const button = (act, label, primary = true) => `<button class="cz-btn small${primary ? ' primary' : ''}" type="button" data-act="${act}" data-id="${esc(item.id)}">${label}</button>`;
    if (item.kind === 'credits') return state.view.creditSales.available ? button('buy', 'Buy') : '<button class="cz-btn small" type="button" disabled>Unavailable</button>';
    if (!owned(item)) return button('buy', 'Buy');
    return inUse(item) ? button('off', 'Turn off', false) : button('on', 'Use');
  }

  function render() {
    const { view } = state;
    if (!view) return;
    const hasCharacters = Array.isArray(view.catalog.characters) && view.catalog.characters.length > 0 && !!window.VioraAnime;
    $('.cz-tabs [data-tab="characters"]').hidden = !hasCharacters;
    if (state.tab === 'characters' && !hasCharacters) state.tab = 'credits';
    const tab = state.tab;
    const equippedCharacter = hasCharacters ? view.catalog.characters.find(item => item.id === view.equipped.characters) : null;
    const heroChar = $('#cz-hero-char');
    heroChar.hidden = !equippedCharacter;
    heroChar.innerHTML = equippedCharacter ? `<span class="cz-hero-art">${draw(equippedCharacter)}</span><small>${esc(equippedCharacter.name)}</small>` : '';
    heroChar.dataset.id = equippedCharacter ? equippedCharacter.id : '';
    $('#cz-points').textContent = fmt(view.points);
    $('#cz-reset').hidden = !Object.values(view.equipped).some(Boolean);
    $$('.cz-tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    const notes = [];
    if (tab === 'credits') notes.push(view.creditSales.reason || 'Bought credits are bonus credits. They never expire and are used after your regular allowance.');
    if (view.refund) notes.push(`Characters and accessories have left the shop. The ${fmt(view.refund.points)} points you spent on them are back in your balance.`);
    $('#cz-note').textContent = notes.join(' ');
    $('#cz-note').hidden = !notes.length;
    $('#cz-shop').innerHTML = (view.catalog[tab] || []).map(item => `<article class="cz-card${inUse(item) ? ' is-selected' : ''}">
      <div class="cz-art">${owned(item) ? '<span class="cz-owned-mark">Owned</span>' : ''}${art(item)}</div>
      <div class="cz-card-body">
        <div class="cz-card-head"><h3>${esc(item.name)}</h3><span class="cz-rarity rarity-${esc(item.rarity)}">${esc(item.rarity)}</span></div>
        <p>${esc(item.description)}</p>
        <div class="cz-card-foot"><span class="cz-price">${POINT}${fmt(item.price)}</span>${actionButton(item)}</div>
        ${item.kind === 'characters' ? `<button class="cz-btn small ghost cz-wide" type="button" data-act="custom" data-id="${esc(item.id)}">${owned(item) ? 'Customize' : 'Try styles'}</button>` : ''}
      </div>
    </article>`).join('');
  }

  function applyView(data) { window.VioraSaved?.save('shop', data); state.view = data; use(data); render(); }

  function openDialog(item) {
    state.item = item;
    // One id per confirmation: pressing Buy again after a dropped connection cannot charge twice.
    state.requestId = 'shop:' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
    const short = state.view.points < item.price;
    $('#cz-dlg-rarity').textContent = item.rarity;
    $('#cz-dlg-rarity').className = 'cz-rarity rarity-' + item.rarity;
    $('#cz-dlg-name').textContent = item.name;
    $('#cz-dlg-price').innerHTML = POINT + fmt(item.price);
    $('#cz-dlg-desc').textContent = item.description;
    $('#cz-dlg-balance').textContent = fmt(state.view.points);
    $('#cz-dlg-stage').innerHTML = art(item, true);
    const buy = $('#cz-dlg-buy'), note = $('#cz-dlg-note');
    buy.textContent = short ? 'Not enough points' : `Buy for ${fmt(item.price)}`;
    buy.disabled = short;
    note.className = 'cz-dialog-note' + (short ? ' bad' : '');
    note.innerHTML = short ? `You need ${fmt(item.price - state.view.points)} more Viora Points. <a href="rewards.html">Earn points in Rewards →</a>` : item.kind === 'credits' ? 'Added to your account right away.' : 'One-time purchase. It stays on your account.';
    $('#cz-dialog').showModal();
  }
  const closeDialog = () => $('#cz-dialog').close();

  /* ---------- character customizer ---------- */
  function swatch(key, option) {
    if (key === 'outfit') return `--sw:linear-gradient(135deg, ${esc(option.main)} 55%, ${esc(option.trim)} 56%)`;
    return option.hex ? `--sw:${esc(option.hex)}` : '';
  }

  function renderCustomizer() {
    const { item, look } = state.draft;
    const isOwned = owned(item);
    $('#cz-cust-stage').innerHTML = draw(item, look);
    $('#cz-cust-opts').innerHTML = GROUPS.map(([key, title]) => {
      const list = state.view.options?.[key] || [];
      const swatches = list.some(option => option.hex || option.main);
      return `<div class="cz-opt-group"><h4>${esc(title)}</h4><div class="cz-opt-row">${list.map(option => `<button type="button" class="cz-opt${swatches ? ' swatch' : ''}" style="${swatch(key, option)}" data-key="${esc(key)}" data-id="${esc(option.id)}" aria-pressed="${look[key] === option.id}" title="${esc(option.name)}" aria-label="${esc(title + ': ' + option.name)}">${swatches ? '' : esc(option.name)}</button>`).join('')}</div></div>`;
    }).join('');
    const save = $('#cz-cust-save'), note = $('#cz-cust-note');
    if (isOwned) {
      save.textContent = 'Save look';
      save.disabled = SAME(look, lookOf(item));
      note.className = 'cz-dialog-note';
      note.textContent = 'Changing how a character looks is free.';
    } else {
      const short = state.view.points < item.price;
      save.textContent = `Buy ${item.name} for ${fmt(item.price)}`;
      save.disabled = false;
      note.className = 'cz-dialog-note' + (short ? ' bad' : '');
      note.textContent = short ? `Preview only. You need ${fmt(item.price - state.view.points)} more Viora Points to keep ${item.name}.` : `Preview only. Buy ${item.name} to keep this look.`;
    }
  }

  function openCustomizer(item) {
    state.draft = { item, look: { ...lookOf(item) } };
    $('#cz-cust-name').textContent = item.name;
    $('#cz-cust-rarity').textContent = item.rarity;
    $('#cz-cust-rarity').className = 'cz-rarity rarity-' + item.rarity;
    renderCustomizer();
    $('#cz-cust').showModal();
  }

  async function saveLook() {
    const { item, look } = state.draft || {};
    if (!item || state.busy) return;
    if (!owned(item)) { $('#cz-cust').close(); openDialog(item); return; }
    state.busy = true;
    $('#cz-cust-save').disabled = true;
    try {
      applyView(await api('/api/shop/customize', 'POST', { itemId: item.id, look }));
      $('#cz-cust').close();
      toast(`${item.name}'s look is saved.`);
    } catch (error) { $('#cz-cust-note').className = 'cz-dialog-note bad'; $('#cz-cust-note').textContent = error.message; $('#cz-cust-save').disabled = false; }
    finally { state.busy = false; }
  }

  async function buy() {
    const item = state.item;
    if (!item || state.busy) return;
    state.busy = true;
    const button = $('#cz-dlg-buy');
    button.disabled = true;
    try {
      applyView(await api('/api/shop/buy', 'POST', { itemId: item.id, requestId: state.requestId }));
      closeDialog();
      toast(item.kind === 'credits' ? `${fmt(item.credits)} credits added.` : `${item.name} is yours.`);
    } catch (error) {
      if (error.code === 'already_owned') { closeDialog(); await load(); toast('You already own this item.'); }
      else { $('#cz-dlg-note').className = 'cz-dialog-note bad'; $('#cz-dlg-note').textContent = error.message; button.disabled = false; }
    } finally { state.busy = false; }
  }

  async function equip(item, on) {
    if (state.busy) return;
    state.busy = true;
    try {
      applyView(await api('/api/shop/equip', 'POST', { kind: item.kind, itemId: on ? item.id : null }));
      toast(on ? `${item.name} is on.` : 'Back to the default look.');
    } catch (error) { toast(error.message, true); }
    finally { state.busy = false; }
  }

  /** Back to the default look. Everything bought stays owned. */
  async function resetLook() {
    if (state.busy) return;
    state.busy = true;
    try {
      for (const [kind, id] of Object.entries(state.view.equipped)) {
        if (id) applyView(await api('/api/shop/equip', 'POST', { kind, itemId: null }));
      }
      toast('Default look restored. Your purchases are still yours.');
    } catch (error) { toast(error.message, true); }
    finally { state.busy = false; }
  }

  function showGate() { $('#cz-gate').classList.add('show'); $('#cz-content').hidden = true; $('#cz-loading').hidden = true; }

  async function load() {
    if (!token()) { showGate(); return; }
    try {
      const data = await api('/api/shop');
      if (!data?.catalog) throw new Error('Viora sent an incomplete reply. Please try again.');
      $('#cz-loading').hidden = true;
      $('#cz-content').hidden = false;
      applyView(data);
    } catch (error) {
      $('#cz-loading').hidden = true;
      if (error.status === 401) { showGate(); return; }
      $('#cz-content').hidden = false;
      const saved = window.VioraSaved?.read('shop');
      if (saved?.data) {
        state.view = saved.data; use(saved.data); render();
        toast('Viora cannot be reached. Showing the shop as saved ' + window.VioraSaved.when(saved) + '.', true);
        clearTimeout(state.retry); state.retry = setTimeout(load, 60000);
        return;
      }
      $('#cz-shop').innerHTML = `<div class="cz-empty"><b>The shop could not load</b>${esc(error.message)}<br><button class="cz-btn" type="button" data-act="retry" style="margin-top:12px">Try again</button></div>`;
    }
  }

  $$('.cz-tabs [data-tab]').forEach(button => button.addEventListener('click', () => { state.tab = button.dataset.tab; render(); }));
  $('#cz-shop').addEventListener('click', event => {
    const button = event.target.closest('[data-act]');
    if (!button) return;
    if (button.dataset.act === 'retry') { load(); return; }
    const item = find(button.dataset.id);
    if (!item) return;
    if (button.dataset.act === 'custom') openCustomizer(item);
    else if (button.dataset.act === 'buy') openDialog(item); else equip(item, button.dataset.act === 'on');
  });
  $('#cz-hero-char').addEventListener('click', () => { const item = find($('#cz-hero-char').dataset.id); if (item) openCustomizer(item); });
  $('#cz-cust-opts').addEventListener('click', event => {
    const button = event.target.closest('.cz-opt');
    if (!button || !state.draft) return;
    state.draft.look[button.dataset.key] = button.dataset.id;
    renderCustomizer();
  });
  $('#cz-cust-reset').addEventListener('click', () => { if (state.draft) { state.draft.look = { ...state.draft.item.look }; renderCustomizer(); } });
  $('#cz-cust-save').addEventListener('click', saveLook);
  $('#cz-cust-close').addEventListener('click', () => $('#cz-cust').close());
  $('#cz-cust').addEventListener('click', event => { if (event.target === $('#cz-cust')) $('#cz-cust').close(); });
  /* A gentle 3D turn that follows the pointer. */
  document.addEventListener('pointermove', event => {
    const stage = event.target.closest?.('.cz-tilt');
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    stage.style.setProperty('--ry', ((event.clientX - box.left) / box.width - 0.5) * 26 + 'deg');
    stage.style.setProperty('--rx', (0.5 - (event.clientY - box.top) / box.height) * 14 + 'deg');
  });
  document.addEventListener('pointerout', event => { const stage = event.target.closest?.('.cz-tilt'); if (stage && !stage.contains(event.relatedTarget)) { stage.style.removeProperty('--ry'); stage.style.removeProperty('--rx'); } });
  $('#cz-reset').addEventListener('click', resetLook);
  $('#cz-dlg-close').addEventListener('click', closeDialog);
  $('#cz-dlg-cancel').addEventListener('click', closeDialog);
  $('#cz-dlg-buy').addEventListener('click', buy);
  $('#cz-dialog').addEventListener('click', event => { if (event.target === $('#cz-dialog')) closeDialog(); });
  window.addEventListener('online', load);
  load();
})();
