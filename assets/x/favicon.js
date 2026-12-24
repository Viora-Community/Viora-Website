/* A status dot on the browser tab icon: blinking gray while Viora is answering, steady green when the answer is ready.
   The green dot stays until the next message. A failed or stopped answer puts the plain logo back. */
let link, plain, timer = 0, run = 0;

function withDot(img, color) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, 64, 64);
  g.beginPath(); g.arc(46, 46, 17, 0, Math.PI * 2);
  g.fillStyle = color; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke();
  return c.toDataURL('image/png');
}
const logo = () => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = plain; });

/* state: 'working', 'done', or anything else for the plain logo */
export async function faviconState(state) {
  link ||= document.querySelector('link[rel="icon"]');
  if (!link) return;
  plain ||= link.getAttribute('href');
  const mine = ++run;
  clearInterval(timer);
  if (state !== 'working' && state !== 'done') { link.href = plain; return; }
  try {
    const img = await logo();
    if (mine !== run) return; // a newer state arrived while the logo was loading
    if (state === 'done') { link.href = withDot(img, '#22c55e'); return; }
    const frames = [withDot(img, '#9ca3af'), plain];
    let n = 0;
    link.href = frames[0];
    timer = setInterval(() => { link.href = frames[++n % 2]; }, 600);
  } catch { link.href = plain; }
}
