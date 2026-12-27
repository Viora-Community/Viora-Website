/* Resume builder: the person types the facts, Viora polishes the wording, the browser saves the PDF. */
import { $, api, load, save, start, who, notice } from './labs-common.js';

const FIELDS = ['name', 'contact', 'target', 'about', 'education', 'skills'];
const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
const MAX_JOBS = 6;

function addJob(job = {}) {
  if ($('#jobs').children.length >= MAX_JOBS) return;
  const box = el('fieldset', '', { className: 'job' });
  const input = (tag, name, label, max) => {
    const field = el(tag, '', { name, maxLength: max, value: job[name] || '', placeholder: label });
    field.setAttribute('aria-label', label);
    return field;
  };
  const remove = el('button', 'Remove job', { type: 'button', className: 'btn ghost' });
  remove.addEventListener('click', () => { box.remove(); keep(); });
  box.append(input('input', 'title', 'Job title', 100), input('input', 'company', 'Company', 100), input('input', 'dates', 'Dates, e.g. 2024 – now', 60),
    input('textarea', 'notes', 'What you did, in your own words', 1200), remove);
  $('#jobs').append(box);
}
const jobs = () => [...$('#jobs').children].map(box => Object.fromEntries([...box.querySelectorAll('input,textarea')].map(f => [f.name, f.value.trim()])))
  .filter(j => j.title || j.company || j.notes);
const form = () => ({ ...Object.fromEntries(FIELDS.map(id => [id, $('#' + id).value.trim()])), jobs: jobs() });
const keep = () => save('resume', { ...form(), sheet: $('#result').hidden ? null : [...$('#sheet').children].map(node => [node.tagName, node.className, node.tagName === 'UL' ? [...node.children].map(li => li.textContent) : node.textContent]), draft: lastDraft });
let lastDraft = null;

/* Built with textContent only: nothing typed or generated is ever read as HTML. */
function render(data, draft) {
  const sheet = $('#sheet'), parts = [el('h1', data.name), el('p', data.contact, { className: 'contact' })];
  const section = (title, ...children) => { if (children.length) parts.push(el('h2', title), ...children); };
  const bullets = lines => { const ul = el('ul', ''); ul.append(...lines.map(line => el('li', line))); return ul; };
  if (data.target) parts.push(el('p', data.target, { className: 'target' }));
  if (draft.summary) section('Summary', el('p', draft.summary));
  section('Experience', ...data.jobs.flatMap((job, i) => [
    el('h3', [job.title, job.company].filter(Boolean).join(', ')), el('p', job.dates, { className: 'dates' }),
    ...(draft.jobs[i]?.length ? [bullets(draft.jobs[i])] : [])
  ]));
  if (data.education) section('Education', ...data.education.split('\n').filter(Boolean).map(line => el('p', line)));
  if (draft.skills.length) section('Skills', el('p', draft.skills.join(' · ')));
  sheet.replaceChildren(...parts);
  $('#result').hidden = false;
}

const TAGS = new Set(['H1', 'H2', 'H3', 'P', 'UL']);
function restore(nodes) {
  $('#sheet').replaceChildren(...nodes.filter(([tag]) => TAGS.has(tag)).map(([tag, className, content]) => {
    const node = el(tag, Array.isArray(content) ? '' : content, { className });
    if (Array.isArray(content)) node.append(...content.map(line => el('li', line)));
    return node;
  }));
  $('#result').hidden = false;
}

if (start()) {
  const saved = load('resume');
  for (const id of FIELDS) $('#' + id).value = saved?.[id] || (id === 'name' ? who().name || '' : '');
  (saved?.jobs?.length ? saved.jobs : [{}]).forEach(addJob);
  if (saved?.draft) { lastDraft = saved.draft; if (saved.sheet) restore(saved.sheet); else render(saved, saved.draft); }
  api('/api/credits').then(c => { const cost = c.costs?.resume; if (c.enabled && !c.unlimited && cost) $('#cost').textContent = `Uses ${cost} credits.`; }).catch(() => {});
  $('#add-job').addEventListener('click', () => addJob());
  $('#make').addEventListener('input', keep);
  $('#sheet').addEventListener('input', keep);
  $('#print').addEventListener('click', () => window.print());
  $('#make').addEventListener('submit', async event => {
    event.preventDefault();
    const button = $('#make-btn'), data = form();
    if (button.disabled) return;
    if (lastDraft && !window.confirm('Write a new draft? Edits you made to the current one will be replaced.')) return;
    notice(''); button.disabled = true; button.textContent = 'Writing…';
    try {
      const { target, about, skills } = data;
      lastDraft = await api('/api/resume', { method: 'POST', body: { target, about, skills, jobs: data.jobs.map(({ title, company, notes }) => ({ title, company, notes })), requestId: crypto.randomUUID() } });
      render(data, lastDraft); keep();
      $('#result').scrollIntoView({ behavior: 'smooth' });
    } catch (error) { notice(error.message); }
    button.disabled = false; button.textContent = 'Write my resume';
  });
}
