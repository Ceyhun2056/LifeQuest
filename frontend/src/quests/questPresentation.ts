export const rewards = { easy: 10, medium: 25, hard: 50 }

export function deadlineLabel(dueAt: string) {
  const due = new Date(dueAt)
  if (due.getTime() < Date.now()) return 'Overdue'
  if (due.toDateString() === new Date().toDateString()) return 'Due today'
  return 'Upcoming'
}
