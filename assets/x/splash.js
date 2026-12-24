/* The Viora logo screen shown while a page of the app is still loading. It is the first thing in <body>.
   First open in a visit: always shown, long enough to be seen. Later page changes: only if loading is slow. */
(function () {
  'use strict';
  var first = true;
  try { first = !sessionStorage.getItem('viora_splash'); sessionStorage.setItem('viora_splash', '1'); } catch (e) {}
  var dark = document.documentElement.getAttribute('data-theme') === 'dark';
  var dots = '';
  for (var i = 0; i < 14; i++) dots += '<i style="left:' + ((i * 37 + 7) % 100) + '%;--d:' + ((i % 7) * 0.35) + 's;--s:' + (4 + (i % 4) * 2) + 'px"></i>';
  var box = document.createElement('div');
  box.id = 'viora-splash';
  box.className = (dark ? 'dark' : '') + (first ? '' : ' later');
  box.setAttribute('role', 'status');
  box.setAttribute('aria-label', 'Viora is loading');
  box.innerHTML = '<style>' +
    '#viora-splash{position:fixed;inset:0;z-index:2147483647;display:grid;place-content:center;justify-items:center;gap:18px;overflow:hidden;background:radial-gradient(60% 50% at 50% 45%,#ece6ff,#fff 75%);transition:opacity .45s ease,transform .45s ease,visibility .45s}' +
    '#viora-splash.dark{background:radial-gradient(60% 50% at 50% 45%,#2b2250,#14111d 75%)}' +
    '#viora-splash.later{animation:vs-in .2s .25s both}' +
    '#viora-splash.done{opacity:0;transform:scale(1.08);visibility:hidden;pointer-events:none;animation:none}' +
    '#viora-splash .mark{position:relative;width:148px;height:148px;display:grid;place-items:center}' +
    '#viora-splash img{width:88px;height:88px;animation:vs-pop .7s cubic-bezier(.2,1.6,.4,1) both,vs-float 2.4s .7s ease-in-out infinite;filter:drop-shadow(0 12px 22px rgba(122,88,255,.45))}' +
    '#viora-splash .ring,#viora-splash .glow{position:absolute;inset:0;border-radius:50%}' +
    '#viora-splash .ring{background:conic-gradient(from 0deg,transparent 0 40%,#7a58ff 70%,#e0529c 88%,#2fa8e8 100%);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));mask:radial-gradient(farthest-side,transparent calc(100% - 4px),#000 calc(100% - 3px));animation:vs-spin 1.1s linear infinite}' +
    '#viora-splash .glow{inset:18px;background:#7a58ff;filter:blur(30px);opacity:.3;animation:vs-pulse 1.8s ease-in-out infinite}' +
    '#viora-splash b{font:800 30px/1 system-ui,-apple-system,"Segoe UI",sans-serif;letter-spacing:.04em;background:linear-gradient(100deg,#7a58ff 20%,#e0529c 40%,#2fa8e8 55%,#7a58ff 80%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:vs-shine 2s linear infinite}' +
    '#viora-splash i{position:absolute;bottom:-12px;width:var(--s);height:var(--s);border-radius:50%;background:linear-gradient(135deg,#7a58ff,#e0529c);opacity:0;animation:vs-rise 3.2s var(--d) ease-in infinite}' +
    '@keyframes vs-in{from{opacity:0}}@keyframes vs-pop{from{opacity:0;transform:scale(.3) rotate(-20deg)}}@keyframes vs-float{50%{transform:translateY(-7px)}}' +
    '@keyframes vs-spin{to{transform:rotate(1turn)}}@keyframes vs-pulse{50%{opacity:.6;transform:scale(1.2)}}@keyframes vs-shine{to{background-position:-250% 0}}' +
    '@keyframes vs-rise{15%{opacity:.6}to{transform:translateY(-85vh);opacity:0}}' +
    '@media(prefers-reduced-motion:reduce){#viora-splash *{animation:none!important}#viora-splash i{display:none}}' +
    '</style>' + dots + '<div class="mark"><span class="glow"></span><span class="ring"></span><img src="assets/mark.png" alt=""></div><b>Viora</b>';
  document.body.insertBefore(box, document.body.firstChild);

  var started = Date.now(), shortest = first ? 900 : 0, gone = false;
  function hide() {
    if (gone) return;
    gone = true;
    setTimeout(function () { box.classList.add('done'); setTimeout(function () { box.remove(); }, 500); }, Math.max(0, shortest - (Date.now() - started)));
  }
  if (document.readyState === 'complete') hide(); else addEventListener('load', hide);
  // A slow picture or an outside script must never keep anyone out.
  setTimeout(hide, 6000);
  // Coming back with the Back button shows the saved page, which must not be covered.
  addEventListener('pageshow', function (e) { if (e.persisted) box.remove(); });
})();
