/* A browser only learns about an imported file after reading the file that imports it, so a page with deep imports
   loads in many slow steps. This lists every imported file in the page head, so they are all fetched at once.
   Run after adding an import or changing a ?v= number:  node tools/preload.mjs  */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGES = ['app.html', 'test/app/index.html', 'community.html', 'planner.html', 'research.html', 'agents.html', 'study.html', 'notebooks.html', 'index.html'];
const START = '<!-- preload:start -->', END = '<!-- preload:end -->';
const STATIC = /(?:^|\n|;)\s*(?:import|export)\s+(?:[\w*${}\s,]+?\s+from\s+)?['"](\.{0,2}\/[^'"]+)['"]/g;

export function wanted(page) {
  const html = fs.readFileSync(path.join(root, page), 'utf8').replace(/<!-- preload:start -->[\s\S]*?<!-- preload:end -->\n?/, '');
  const base = new URL(/<base href="([^"]+)"/.exec(html)?.[1] || './', 'http://site/' + page);
  const seen = new Set(), direct = new Set(), styles = new Set();
  const walk = url => {
    const file = path.join(root, decodeURIComponent(url.pathname));
    if (seen.has(url.href) || !fs.existsSync(file)) return;
    seen.add(url.href);
    for (const m of fs.readFileSync(file, 'utf8').matchAll(STATIC)) walk(new URL(m[1], url));
  };
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!/type="module"/.test(m[1])) continue;
    const src = /src="([^"]+)"/.exec(m[1])?.[1];
    if (src) { const url = new URL(src, base); direct.add(url.href); walk(url); }
    for (const i of m[2].matchAll(STATIC)) walk(new URL(i[1], base));
  }
  // Stylesheets pulled in with @import wait the same way.
  for (const m of html.matchAll(/<link rel="stylesheet" href="([^":]+)"/g)) {
    const url = new URL(m[1], base), file = path.join(root, url.pathname);
    if (fs.existsSync(file)) for (const i of fs.readFileSync(file, 'utf8').matchAll(/@import url\(["']([^"':]+)["']\)/g)) styles.add(new URL(i[1], url).href);
  }
  const rel = href => { const u = new URL(href); return path.posix.relative(path.posix.dirname(base.pathname + 'x'), u.pathname) + u.search; };
  return [...[...styles].map(h => `<link rel="preload" as="style" href="${rel(h)}">`),
    ...[...seen].filter(h => !direct.has(h)).map(h => `<link rel="modulepreload" href="${rel(h)}">`)];
}
export const block = lines => `${START}\n${lines.join('\n')}\n${END}\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const page of PAGES) {
    const file = path.join(root, page), lines = wanted(page);
    let html = fs.readFileSync(file, 'utf8').replace(/<!-- preload:start -->[\s\S]*?<!-- preload:end -->\n?/, '');
    if (lines.length) {
      // After <base> when there is one, and before the first stylesheet.
      const at = html.search(/<link rel="stylesheet"/);
      if (at < 0) continue;
      html = html.slice(0, at) + block(lines) + html.slice(at);
    }
    fs.writeFileSync(file, html);
    console.log(page, lines.length);
  }
}
