// All dates in the app are 'YYYY-MM-DD' strings in the phone's local time zone,
// and months are 'YYYY-MM'. Strings compare and sort correctly, and they're
// exactly what Postgres `date` columns expect.

export function todayISO() {
    return new Date().toLocaleDateString('en-CA')
}

// 'YYYY-MM-DD' → a Date at local midnight (new Date('2026-11-23') would be UTC midnight,
// which is still the previous day in Brazil)
function parseISO(iso: string) {
    const [year, month, day] = iso.split('-').map(Number)
    return new Date(year, month - 1, day)
}

// Moves a day forwards or backwards; Date handles month and year rollover
export function addDays(iso: string, days: number) {
    const date = parseISO(iso)
    date.setDate(date.getDate() + days)
    return date.toLocaleDateString('en-CA')
}

// 'Today', 'Yesterday', 'Tomorrow', or 'Mon, Nov 21' (with the year when it isn't this year)
export function formatDay(iso: string) {
    const today = todayISO()
    if (iso === today) return 'Today'
    if (iso === addDays(today, -1)) return 'Yesterday'
    if (iso === addDays(today, 1)) return 'Tomorrow'
    return parseISO(iso).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        ...(iso.slice(0, 4) !== today.slice(0, 4) && { year: 'numeric' }),
    })
}

// Same day N months later, clamped to the month's end (Jan 31 + 1 month → Feb 28)
export function addMonthsToDate(iso: string, months: number) {
    const [year, month, day] = iso.split('-').map(Number)
    const lastDay = new Date(year, month - 1 + months + 1, 0).getDate()
    return new Date(year, month - 1 + months, Math.min(day, lastDay)).toLocaleDateString('en-CA')
}

export function currentMonth() {
    return todayISO().slice(0, 7)
}

export function addMonths(month: string, months: number) {
    const [year, m] = month.split('-').map(Number)
    const date = new Date(year, m - 1 + months, 1)
    return date.toLocaleDateString('en-CA').slice(0, 7)
}

// First and last day of a month, for "spent_on between from and to" queries
export function monthBounds(month: string) {
    const [year, m] = month.split('-').map(Number)
    const lastDay = new Date(year, m, 0).getDate() // day 0 of next month = last day of this one
    return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` }
}

// 'December 2026', or 'Dec' when short
export function formatMonth(month: string, short = false) {
    return parseISO(`${month}-01`).toLocaleDateString('en-US', short
        ? { month: 'short' }
        : { month: 'long', year: 'numeric' })
}
