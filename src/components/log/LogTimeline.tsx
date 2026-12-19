import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { APPETITE_LABELS, hasContent, type Appetite, type LogSummary } from '@/lib/dailyLogs'
import { formatDay } from '@/lib/dates'

const kg = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const PAGE = 7

// Everything written that day as one plain line
function summary(log: LogSummary) {
  const photos = log.photo_paths.length
  return [
    ...log.symptoms,
    log.appetite && APPETITE_LABELS[log.appetite as Appetite],
    log.weight_kg !== null && `${kg.format(log.weight_kg)} kg`,
    log.extra_medications,
    photos > 0 && `${photos} ${photos === 1 ? 'photo' : 'photos'}`,
    log.notes,
  ]
    .filter(Boolean)
    .join(', ')
}

type LogTimelineProps = {
  logs: LogSummary[] // oldest first, as loaded
  selected: string // the day open in the form, left out of the list
  onSelect: (date: string) => void
}

// The other days that have something written, newest first. Tapping one opens it.
function LogTimeline({ logs, selected, onSelect }: LogTimelineProps) {
  const [shown, setShown] = useState(PAGE)
  const days = logs.filter((log) => hasContent(log) && log.log_date !== selected).reverse()
  if (days.length === 0) return null

  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-sm font-medium text-muted-foreground">Other days</h2>
      <ul className="flex flex-col divide-y">
        {days.slice(0, shown).map((log) => (
          <li key={log.log_date}>
            <button
              type="button"
              onClick={() => onSelect(log.log_date)}
              className="flex w-full cursor-pointer gap-4 py-3 text-left text-sm"
            >
              <span className="w-24 shrink-0 font-medium">{formatDay(log.log_date)}</span>
              <span className="line-clamp-2 min-w-0 text-muted-foreground">{summary(log)}</span>
            </button>
          </li>
        ))}
      </ul>
      {days.length > shown && (
        <Button variant="ghost" size="sm" className="self-center" onClick={() => setShown((n) => n + PAGE)}>
          Show older days
        </Button>
      )}
    </section>
  )
}

export default LogTimeline
