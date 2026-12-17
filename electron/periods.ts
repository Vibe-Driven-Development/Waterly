import type { DateRange, Period, Usage } from '../src/contracts'

const dayLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' })

// Date-only ISO strings normally parse as UTC. Keep the user's calendar day
// and reject overflow dates before using them as scan boundaries.
function localDate(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw Error('Invalid date')
  const date = new Date(value + 'T00:00:00')
  const [year, month, day] = value.split('-').map(Number)
  if (!year || year !== date.getFullYear() || month !== date.getMonth() + 1 || day !== date.getDate())
    throw Error('Invalid date')
  return date
}

function dates(from: Date, through: Date) {
  const first = dayLabel.format(from)
  const last = dayLabel.format(through) + ', ' + through.getFullYear()
  if (from.getTime() === through.getTime()) return last
  return first + (from.getFullYear() !== through.getFullYear() ? ', ' + from.getFullYear() : '') + ' – ' + last
}

function nextDay(date: Date) {
  const next = new Date(date)
  next.setDate(next.getDate() + 1)
  return next
}

// Count both endpoints, including today. Presets and matching custom
// ranges always give the lagoon the same fraction of a calendar month.
function calendarMonths(start: Date, end: Date) {
  const monthDays = (date: Date) => {
    const finalDay = new Date(date)
    finalDay.setMonth(date.getMonth() + 1, 0)
    return finalDay.getDate()
  }
  const apart = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth()
  const firstLength = monthDays(start)
  if (!apart) return (end.getDate() - start.getDate() + 1) / firstLength
  return apart - 1 + (firstLength - start.getDate() + 1) / firstLength + end.getDate() / monthDays(end)
}

export function makePeriod(period: Period, now: Date, range?: DateRange) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const start = range ? localDate(range.from) : new Date(today)
  const end = range ? localDate(range.through) : today
  if (start > end || end > today) throw Error('Invalid date range')
  if (period === 'week') start.setDate(start.getDate() - (today.getDay() + 6) % 7)
  if (period === 'month') start.setDate(1)
  if (period === 'year') start.setMonth(0, 1)
  const from = start.getTime()
  const until = nextDay(end).getTime()
  const usage: Usage = {
    calendarMonths: calendarMonths(start, end),
    prompts: 0, tokens: 0, sessions: 0, dates: dates(start, end), buckets: []
  }
  const sessions = new Set<string>()
  const days = Math.round((until - from) / 86400000)
  const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1
  const hourly = days === 1 && (period === 'day' || period === 'custom')
  const scale = period === 'year' ? 'month' : days <= 35 ? 'day' : days <= 126 ? 'week' :
    months <= 36 ? 'month' : 'year'
  const boundaries: number[] = []
  if (hourly) {
    for (let i = 0; i < 24; i++) usage.buckets.push({ label: String(i).padStart(2, '0') + ':00', prompts: 0 })
  } else {
    // Step in local calendar units. The first and last bars can be partial.
    const stride = Math.ceil((end.getFullYear() - start.getFullYear() + 1) / 36)
    const cursor = new Date(start)
    do {
      const first = new Date(cursor)
      if (scale === 'day') cursor.setDate(cursor.getDate() + 1)
      if (scale === 'week') cursor.setDate(cursor.getDate() + 7 - (cursor.getDay() + 6) % 7)
      if (scale === 'month') cursor.setMonth(cursor.getMonth() + 1, 1)
      if (scale === 'year') cursor.setFullYear(cursor.getFullYear() + stride, 0, 1)
      const last = new Date(Math.min(until, cursor.getTime()) - 1)
      last.setHours(0, 0, 0, 0)
      const label = scale === 'day' ? dayLabel.format(first) :
        scale === 'week' ? dates(first, last) :
        scale === 'month' ? monthLabel.format(first) :
        first.getFullYear() === last.getFullYear() ? String(first.getFullYear()) :
          first.getFullYear() + ' – ' + last.getFullYear()
      boundaries.push(cursor.getTime())
      usage.buckets.push({ label, prompts: 0 })
    } while (cursor <= end)
  }
  return {
    start: from, usage,
    add(id: string, event: { at: number, turn?: string, tokens?: number }) {
      if (event.at < from || event.at >= until || event.at > now.getTime()) return
      if (event.tokens) usage.tokens += event.tokens
      if (!event.turn) return
      const index = hourly ? new Date(event.at).getHours() : boundaries.findIndex(t => t > event.at)
      usage.buckets[index].prompts++
      usage.prompts++
      sessions.add(id)
      usage.sessions = sessions.size
    }
  }
}
