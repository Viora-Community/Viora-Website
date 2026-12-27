/* Daily briefing: weather (Open-Meteo), today's Planner tasks and shared headlines. */
import { $, api, load, save, start, who, notice } from './labs-common.js';
import { getWeather, temperature } from './assets/x/weather.js';
import { todaysTasks } from './briefing-tasks.js';

const unit = ['US', 'LR', 'MM'].includes(new Intl.Locale(navigator.language || 'en').region) ? 'F' : 'C';
const el = (tag, text, props = {}) => Object.assign(document.createElement(tag), { textContent: text, ...props });
let asked = 0;

async function showWeather(question, location) {
  const box = $('#weather'), mine = ++asked;
  box.textContent = 'Loading…';
  try {
    const w = await getWeather(question, { location });
    if (mine !== asked) return;
    const today = w.days[0];
    box.replaceChildren(
      el('b', `${temperature(w.temperature, unit)} · ${w.description}`),
      el('span', `${w.location.name}. High ${temperature(today.high, unit)}, low ${temperature(today.low, unit)}${today.precipitation == null ? '' : `, ${Math.round(today.precipitation)}% chance of rain or snow`}.`)
    );
  } catch (error) { if (mine === asked) box.textContent = error.message; }
}

async function showTasks() {
  const list = $('#tasks');
  try {
    const data = await api('/api/planner');
    const tasks = todaysTasks(data.state?.tasks || data.tasks || []);
    list.replaceChildren(...(tasks.length
      ? tasks.map(t => el('li', t.title + (t.overdue ? ' (overdue)' : ''), { className: t.overdue ? 'late' : '' }))
      : [el('li', 'Nothing due today.', { className: 'muted' })]));
  } catch (error) { list.replaceChildren(el('li', error.message, { className: 'muted' })); }
}

async function showNews() {
  const box = $('#news');
  try {
    const { sections } = await api('/api/briefing');
    if (!sections.length) return box.replaceChildren(el('p', 'Headlines are unavailable right now. Try again later.', { className: 'muted' }));
    box.replaceChildren(...sections.flatMap(section => {
      const list = el('ul', '', { className: 'list' });
      for (const item of section.items) {
        const li = el('li', '');
        li.append(el('a', item.title, { href: item.url, target: '_blank', rel: 'noopener noreferrer' }), el('small', item.source));
        list.append(li);
      }
      return [el('h3', section.title), list];
    }));
  } catch (error) { box.replaceChildren(el('p', error.message, { className: 'muted' })); }
}

if (start()) {
  const hour = new Date().getHours(), first = String(who().name || '').split(' ')[0];
  $('#heading').textContent = `Good ${hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}${first ? ', ' + first : ''}`;
  const city = load('briefing_city');
  if (city) { $('#city').value = city; showWeather('weather in ' + city); }
  else $('#weather').textContent = 'Type a city or use your location to see the weather.';
  $('#place').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('#city').value.trim();
    if (!name) return;
    save('briefing_city', name); notice(''); showWeather('weather in ' + name);
  });
  $('#here').addEventListener('click', () => {
    if (!navigator.geolocation) return notice('This browser cannot share a location. Type a city instead.');
    navigator.geolocation.getCurrentPosition(
      p => { notice(''); showWeather('weather', { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }); },
      () => notice('Location was not shared. Type a city instead.'), { timeout: 10000 });
  });
  showTasks(); showNews();
}
