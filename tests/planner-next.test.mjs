import test from 'node:test';
import assert from 'node:assert/strict';
import { doNext, whyNext } from '../assets/x/planner-next.js';

test('overdue comes first, then today by priority; finished and archived are left out', () => {
  const t = (id, dueDate, extra = {}) => ({ id, dueDate, status: 'todo', priority: 'normal', ...extra });
  const list = [t('none', ''), t('today', '2026-01-02'), t('urgent', '2026-01-02', { priority: 'urgent' }), t('late', '2026-01-01', { priority: 'low' }),
    t('done', '2026-01-01', { status: 'completed' }), t('old', '2026-01-01', { archived: true })];
  assert.deepEqual(doNext(list, '2026-01-02').map(x => x.id), ['late', 'urgent', 'today']);
  assert.equal(whyNext(list[2], '2026-01-02'), 'Due today · urgent priority');
});
