export function dayKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function upcomingDays(today: Date) {
  return Array.from({ length: 7 }, (_, index) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + index))
}

export function tomorrowDeadline(deadline: Date, today: Date) {
  // Preserve the local clock time across daylight-saving transitions.
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1,
    deadline.getHours(), deadline.getMinutes(), deadline.getSeconds(), deadline.getMilliseconds())
}
