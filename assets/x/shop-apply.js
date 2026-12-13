/* Applies the account's Viora Shop looks (theme, wallpaper, bubble style, font) on every page that loads this.
   The data comes from /api/shop or the last cached copy; nothing here decides a price or a balance. */
(() => {
  'use strict';
  const API = 'https://viora-auth-website.onrender.com';
  const CACHE_KEY = 'viora_customize_v1'; // the key older pages and community-theme.js already watch
  const VARS = { bg: '--vtheme-bg', panel: '--vtheme-panel', raised: '--vtheme-raised', line: '--vtheme-line', text: '--vtheme-text', muted: '--vtheme-muted', accent: '--vtheme-accent', accent2: '--vtheme-accent2', onAccent: '--vtheme-onaccent' };
  const token = () => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  const read = () => { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; } };

  function apply(looks) {
    const root = document.documentElement, theme = looks?.theme;
    Object.values(VARS).forEach(key => root.style.removeProperty(key));
    if (theme?.vars) {
      for (const [key, css] of Object.entries(VARS)) if (theme.vars[key]) root.style.setProperty(css, theme.vars[key]);
      root.dataset.vtheme = theme.id;
    } else root.removeAttribute('data-vtheme');
    for (const [name, attr] of [['wallpaper', 'data-vwall'], ['bubble', 'data-vbubble'], ['font', 'data-vfont']]) {
      if (looks?.[name]) root.setAttribute(attr, looks[name]); else root.removeAttribute(attr);
    }
  }

  /** Stores and applies the switched-on looks from a /api/shop response. */
  function use(data) {
    const looks = {
      theme: (data.catalog?.themes || []).find(item => item.id === data.equipped?.themes) || null,
      wallpaper: data.equipped?.wallpapers || null, bubble: data.equipped?.bubbles || null, font: data.equipped?.fonts || null
    };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(looks)); } catch {}
    apply(looks);
  }

  async function refresh() {
    if (!token()) return;
    try {
      const r = await fetch(API + '/api/shop', { headers: { Authorization: 'Bearer ' + token() }, cache: 'no-store' });
      if (!r.ok) return;
      const data = await r.json();
      if (data?.catalog && data.equipped) use(data);
    } catch {}
  }

  window.VioraShop = { API, token, apply, use, refresh };
  apply(read());
  if (document.body?.dataset.page !== 'shop') refresh(); // the shop page loads it itself
})();
