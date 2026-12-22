/* "Do next": which open tasks to work on first. Overdue, then due today, then soon; priority and the
   Important mark break ties. No AI call, so it is instant and always explainable. */
const RANK = { urgent: 0, high: 1, normal: 2, low: 3 };
const bucket = (t, today) => !t.dueDate ? 3 : t.dueDate < today ? 0 : t.dueDate === today ? 1 : 2;

export function doNext(tasks, today, limit = 3) {
  return tasks.filter(t => !t.archived && t.status !== 'completed')
    .sort((a, b) => bucket(a, today) - bucket(b, today)
      || (RANK[a.priority] ?? 2) - (RANK[b.priority] ?? 2)
      || Number(!!b.important) - Number(!!a.important)
      || String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')))
    .slice(0, limit);
}

export const whyNext = (t, today) => ['Overdue', 'Due today', 'Coming up', 'No date'][bucket(t, today)]
  + (t.priority === 'urgent' || t.priority === 'high' ? ' · ' + t.priority + ' priority' : '');
