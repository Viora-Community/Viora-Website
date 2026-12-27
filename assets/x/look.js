/* Two small helpers on every page: an offline notice, and Ctrl/⌘ + K to jump between Viora's pages.
   (The AI chat and Community already have their own Ctrl/⌘ + K, so it is left to them there.) */
(function () {
  'use strict';
  var PAGES = [['AI Chat', 'app.html'], ['Community', 'community.html'], ['Planner', 'planner.html'], ['Deep Research', 'research.html'],
    ['Notebooks', 'notebooks.html'], ['Daily briefing', 'briefing.html'], ['Resume builder', 'resume.html'], ['Rewards', 'rewards.html'], ['Shop', 'shop.html'], ['Account', 'account.html'], ['Help', 'help.html']];
  var here = location.pathname.split('/').pop();
  var note = null;
  function network() {
    if (navigator.onLine) { if (note) note.remove(); note = null; return; }
    if (note) return;
    note = document.createElement('div');
    note.className = 'vx-offline'; note.setAttribute('role', 'status');
    note.textContent = 'You’re offline. Some things will not load until you reconnect.';
    document.body.appendChild(note);
  }
  addEventListener('online', network); addEventListener('offline', network);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', network); else network();

  if (here === 'app.html' || here === 'community.html') return;
  var box = null;
  function open() {
    if (box) return;
    box = document.createElement('dialog');
    box.className = 'vx-go'; box.setAttribute('aria-label', 'Go to a page');
    box.innerHTML = '<input type="text" placeholder="Go to…" aria-label="Go to" autocomplete="off"><div role="listbox"></div>';
    var input = box.firstChild, list = box.lastChild, picked = 0, shown = [];
    function paint() {
      var q = input.value.trim().toLowerCase();
      shown = PAGES.filter(function (p) { return p[0].toLowerCase().indexOf(q) >= 0; });
      picked = Math.max(0, Math.min(picked, shown.length - 1));
      list.innerHTML = shown.map(function (p, i) { return '<a role="option" aria-selected="' + (i === picked) + '" href="' + p[1] + '">' + p[0] + '</a>'; }).join('');
    }
    input.addEventListener('input', function () { picked = 0; paint(); });
    box.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); picked = (picked + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % (shown.length || 1); paint(); }
      else if (e.key === 'Enter' && shown[picked]) { e.preventDefault(); location.href = shown[picked][1]; }
      e.stopPropagation();
    });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
    box.addEventListener('close', function () { box.remove(); box = null; });
    document.body.appendChild(box); paint(); box.showModal(); input.focus();
  }
  addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && !e.defaultPrevented && !document.querySelector('dialog[open]')) { e.preventDefault(); open(); }
  });
})();
