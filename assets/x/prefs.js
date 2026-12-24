/* Viora appearance preferences (shared by the website and the web app).
   - Default look = the extension's light pastel look with the violet accent.
   - Users can change theme (light/dark) and accent in Settings; the choice is stored in
     localStorage (viora_theme, viora_accent) and applied before first paint to avoid a flash.
   - The web app now supports both themes; <html data-fixed-theme> still pins a page to one. */
(function () {
  'use strict';
  var ACCENTS = [
    { id: 'violet', name: 'Viora violet', hex: '#7a58ff' },
    { id: 'blue',   name: 'Sky',          hex: '#2f8fe8' },
    { id: 'mint',   name: 'Mint',         hex: '#1fa97f' },
    { id: 'amber',  name: 'Amber',        hex: '#e08a1e' },
    { id: 'rose',   name: 'Rose',         hex: '#e8527f' }
  ];
  var root = document.documentElement;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function validAccent(a) { return ACCENTS.some(function (x) { return x.id === a; }); }
  /* "New" is the current design; "Classic" is the one before it, kept so anyone can go back. */
  function look() { return get('viora_look') === 'classic' ? 'classic' : 'new'; }
  try { var asked = new URLSearchParams(location.search).get('look'); if (asked === 'classic' || asked === 'new') put('viora_look', asked); } catch (e) {}
  function setLook(v) { put('viora_look', v === 'classic' ? 'classic' : 'new'); apply(); }
  function apply() {
    root.setAttribute('data-look', look());
    var a = get('viora_accent');
    if (validAccent(a) && a !== 'violet') root.setAttribute('data-accent', a); else root.removeAttribute('data-accent');
    if (!root.hasAttribute('data-fixed-theme')) {
      var t = get('viora_theme'); root.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
    }
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', root.getAttribute('data-theme') === 'light' ? '#f6f8fe' : '#17141f');
  }
  function setAccent(id) { if (!validAccent(id)) return; put('viora_accent', id); apply(); }
  function setTheme(t) { put('viora_theme', t === 'dark' ? 'dark' : 'light'); apply(); }
  function reset() { try { localStorage.removeItem('viora_accent'); localStorage.removeItem('viora_theme'); localStorage.removeItem('viora_look'); } catch (e) {} apply(); }
  /* Render the picker into a container element. opts.theme=false hides the dark/light choice. */
  function mount(el, opts) {
    opts = opts || {};
    var cur = validAccent(get('viora_accent')) ? get('viora_accent') : 'violet';
    var showTheme = opts.theme !== false && !root.hasAttribute('data-fixed-theme');
    var th = root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    el.innerHTML =
      '<div class="pf-row"><b>Style</b><div class="pf-seg" role="radiogroup" aria-label="Style">' +
        ['new', 'classic'].map(function (v) { return '<button type="button" role="radio" aria-checked="' + (v === look()) + '" data-pf-look="' + v + '">' + (v === 'new' ? 'New' : 'Classic') + '</button>'; }).join('') + '</div></div>' +
      (showTheme ? '<div class="pf-row"><b>Theme</b><div class="pf-seg" role="radiogroup" aria-label="Theme">' +
        ['light', 'dark'].map(function (t) { return '<button type="button" role="radio" aria-checked="' + (t === th) + '" data-pf-theme="' + t + '">' + (t === 'light' ? 'Light' : 'Dark') + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="pf-row"><b>Accent colour</b><div class="pf-sw" role="radiogroup" aria-label="Accent colour">' +
      ACCENTS.map(function (a) { return '<button type="button" role="radio" aria-checked="' + (a.id === cur) + '" data-pf-accent="' + a.id + '" title="' + a.name + '" aria-label="' + a.name + '" style="--sw:' + a.hex + '"></button>'; }).join('') +
      '</div></div><p class="pf-note">' + (showTheme ? 'Viora’s default is the white look. ' : '') + 'Your choice is saved on this device.</p>' +
      '<button type="button" class="pf-reset" data-pf-reset>Reset to default look</button>';
    el.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pfAccent) setAccent(b.dataset.pfAccent);
      else if (b.dataset.pfTheme) setTheme(b.dataset.pfTheme);
      else if (b.dataset.pfLook) setLook(b.dataset.pfLook);
      else if (b.hasAttribute('data-pf-reset')) reset();
      else return;
      mount(el, opts);
    };
  }
  apply();
  window.VioraPrefs = { ACCENTS: ACCENTS, apply: apply, setAccent: setAccent, setTheme: setTheme, setLook: setLook, reset: reset, mount: mount };
})();
