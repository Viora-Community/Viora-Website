/** Open tasks that are overdue or due today, oldest first. Dates are the person's local calendar day. */
export function todaysTasks(tasks, now = new Date()) {
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return tasks.filter(t => t.status !== 'completed' && t.dueDate && t.dueDate.slice(0, 10) <= today)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 12)
    .map(t => ({ title: t.title, overdue: t.dueDate.slice(0, 10) < today }));
}
