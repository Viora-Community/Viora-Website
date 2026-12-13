/* Runs in <head>. Applies the saved shop looks before the first paint, so they never flash the default. */
(() => {
  try {
    const cache = JSON.parse(localStorage.getItem('viora_customize_v1') || 'null');
    for (const [name, attr] of [['wallpaper', 'data-vwall'], ['bubble', 'data-vbubble'], ['font', 'data-vfont']]) {
      if (cache && cache[name]) document.documentElement.setAttribute(attr, cache[name]);
    }
    const theme = cache && cache.theme;
    if (!theme || !theme.vars) return;
    const vars = {
      bg: '--vtheme-bg', panel: '--vtheme-panel', raised: '--vtheme-raised', line: '--vtheme-line',
      text: '--vtheme-text', muted: '--vtheme-muted', accent: '--vtheme-accent',
      accent2: '--vtheme-accent2', onAccent: '--vtheme-onaccent'
    };
    for (const [key, css] of Object.entries(vars)) if (theme.vars[key]) document.documentElement.style.setProperty(css, theme.vars[key]);
    document.documentElement.dataset.vtheme = theme.id;
  } catch {}
})();
