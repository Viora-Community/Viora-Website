import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { todaysTasks } from '../briefing-tasks.js';

test('the briefing lists open tasks due today or earlier, oldest first', () => {
  const now = new Date('2026-12-27T12:00:00Z');
  const tasks = [{ title: 'today', dueDate: '2026-12-27' }, { title: 'late', dueDate: '2026-12-01' }, { title: 'later', dueDate: '2027-01-01' }, { title: 'done', dueDate: '2026-12-01', status: 'completed' }, { title: 'none' }];
  assert.deepEqual(todaysTasks(tasks, now), [{ title: 'late', overdue: true }, { title: 'today', overdue: false }]);
});

test('new pages are linked from the app and never write HTML from data', async () => {
  const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
  for (const page of ['briefing', 'resume']) {
    assert.ok((await read('app.html')).includes(`href="${page}.html"`), page);
    assert.doesNotMatch(await read(page + '.js'), /innerHTML/);
  }
});
