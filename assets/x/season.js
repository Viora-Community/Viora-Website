/* Seasonal look chosen in /admin → Features. Fails silently and keeps the last season seen. */
(function () {
  'use strict';
  var API = 'https://viora-auth-website.onrender.com', KEY = 'viora_season';
  var LOOKS = {
    spring:    { accent: '#d9579b', icons: ['🌸', '🌼'], rise: false },
    summer:    { accent: '#e8890c', icons: ['✨', '☀️'], rise: true },
    autumn:    { accent: '#c2591d', icons: ['🍁', '🍂'], rise: false },
    winter:    { accent: '#2f86d6', icons: ['❄', '❅'], rise: false },
    halloween: { accent: '#e2660f', icons: ['🎃', '🦇'], rise: false },
    holidays:  { accent: '#c8324a', icons: ['❄', '🎄', '🎁'], rise: false }
  };
  // "auto": northern-hemisphere months, with Halloween and the December holidays.
  function resolve(name, date) {
    if (name !== 'auto') return LOOKS[name] ? name : 'off';
    var m = date.getMonth(), d = date.getDate();
    if (m === 9 && d >= 24) return 'halloween';
    if (m === 11 && d >= 15) return 'holidays';
    if (m >= 2 && m <= 4) return 'spring';
    if (m >= 5 && m <= 7) return 'summer';
    if (m >= 8 && m <= 10) return 'autumn';
    return 'winter';
  }
  if (typeof window === 'undefined' || !window.document) { if (typeof module !== 'undefined') module.exports = { resolve: resolve }; return; }
  var doc = document, root = doc.documentElement, layer = null;
  function apply(season) {
    var name = resolve(season && season.name, new Date()), look = LOOKS[name];
    var old = doc.getElementById('viora-season-style'); if (old) old.remove();
    if (layer) { layer.remove(); layer = null; }
    if (!look) { root.removeAttribute('data-season'); return; }
    root.setAttribute('data-season', name);
    var css = '#viora-season{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2147483000}'
      + '#viora-season i{position:absolute;top:-8vh;font-style:normal;opacity:.7;animation:viora-fall linear infinite;color:#8ec5ff}'
      + '#viora-season.rise i{top:auto;bottom:-8vh;animation-name:viora-rise}'
      + '@keyframes viora-fall{to{transform:translate3d(4vw,116vh,0) rotate(320deg)}}'
      + '@keyframes viora-rise{50%{opacity:.8}to{transform:translate3d(-3vw,-116vh,0);opacity:0}}'
      + '@media (prefers-reduced-motion:reduce){#viora-season{display:none}}';
    if (season.accent !== false) css += ':root[data-season]:not([data-accent]){--accent-user:' + look.accent + '}';
    var style = doc.createElement('style'); style.id = 'viora-season-style'; style.textContent = css; doc.head.appendChild(style);
    if (season.effects === false) return;
    layer = doc.createElement('div'); layer.id = 'viora-season'; layer.setAttribute('aria-hidden', 'true'); if (look.rise) layer.className = 'rise';
    var count = window.innerWidth < 700 ? 10 : 22;
    for (var n = 0; n < count; n++) {
      var p = doc.createElement('i'); p.textContent = look.icons[n % look.icons.length];
      p.style.cssText = 'left:' + (Math.random() * 100).toFixed(1) + '%;font-size:' + (10 + Math.random() * 12).toFixed(0) + 'px;animation-duration:' + (10 + Math.random() * 12).toFixed(1) + 's;animation-delay:-' + (Math.random() * 20).toFixed(1) + 's';
      layer.appendChild(p);
    }
    doc.body.appendChild(layer);
  }
  function run() {
    var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (saved) apply(saved);
    fetch(API + '/api/site/notices', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.season || JSON.stringify(d.season) === JSON.stringify(saved)) return;
      try { localStorage.setItem(KEY, JSON.stringify(d.season)); } catch (e) {}
      apply(d.season);
    }).catch(function () {});
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', run); else run();
})();
