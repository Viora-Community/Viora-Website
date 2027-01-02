/* The shared Viora sidebar for pages that are not built on viora-pages.css (Plugins). Wide screens only; phones keep the top bar. */
import { ic } from './ic.js';

const GROUPS = [['FEATURES', [['/app.html', 'chat', 'AI Chat'], ['/briefing.html', 'sparkle', 'Daily briefing'], ['/planner.html', 'planner', 'Planner']]],
  ['LEARN', [['/study.html', 'cap', 'Study'], ['/research.html', 'search', 'Deep Research'], ['/notebooks.html', 'notebooks', 'Notebooks']]],
  ['CREATE', [['/agents.html', 'bot', 'Agents'], ['/resume.html', 'edit', 'Resume builder'], ['/plugins/', 'plug', 'Plugins']]]];

const side = document.createElement('aside');
side.className = 'vx-side';
side.setAttribute('aria-label', 'Viora navigation');
side.innerHTML = '<a class="vx-logo" href="/app.html"><img src="/assets/mark.png" alt="" width="26" height="26"><span>Viora AI</span></a>' +
  GROUPS.map(([title, links]) => `<h6>${title}</h6>` + links.map(([href, icon, label]) =>
    `<a href="${href}"${href === '/plugins/' ? ' aria-current="page"' : ''}><span class="vx-ico">${ic(icon)}</span>${label}</a>`).join('')).join('');
document.body.prepend(side);
