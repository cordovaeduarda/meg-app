import { useState } from 'react'
import { Camera, ListChecks, Pill } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { APPETITE_LABELS, hasContent, type Appetite, type LogSummary } from '@/lib/dailyLogs'
import { formatDay } from '@/lib/dates'
import { cn } from '@/lib/utils'

const kg = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const PAGE = 10

type LogTimelineProps = {
  logs: LogSummary[] // oldest first, as loaded
  selected: string
  onSelect: (date: string) => void
}

// Every day that has something written, newest first, so nothing gets lost
// behind the day arrows. Tapping a day opens it in the form above.
function LogTimeline({ logs, selected, onSelect }: LogTimelineProps) {
  const [shown, setShown] = useState(PAGE)
  const days = logs.filter(hasContent).reverse()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="size-4" /> Recent days
        </CardTitle>
        <CardDescription>
          {days.length === 0 ? 'Days you log will show up here.' : 'Tap a day to see or change it.'}
        </CardDescription>
      </CardHeader>
      {days.length > 0 && (
        <CardContent className="flex flex-col gap-2">
          <ul className="flex flex-col divide-y">
            {days.slice(0, shown).map((log) => {
              const poorAppetite = log.appetite === 'none' || log.appetite === 'low'
              return (
                <li key={log.log_date}>
                  <button
                    type="button"
                    onClick={() => onSelect(log.log_date)}
                    className={cn(
                      '-mx-2 flex w-[calc(100%+1rem)] cursor-pointer flex-col gap-1.5 rounded-lg px-2 py-3 text-left text-sm hover:bg-muted/60',
                      log.log_date === selected && 'bg-muted',
                    )}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-medium">{formatDay(log.log_date)}</span>
                      {log.weight_kg !== null && (
                        <span className="text-muted-foreground">{kg.format(log.weight_kg)} kg</span>
                      )}
                    </div>

                    {(log.appetite || log.symptoms.length > 0) && (
                      <div className="flex flex-wrap gap-1">
                        {log.appetite && (
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-xs',
                              poorAppetite ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : 'bg-muted',
                            )}
                          >
                            {APPETITE_LABELS[log.appetite as Appetite]}
                          </span>
                        )}
                        {log.symptoms.map((s) => (
                          <span key={s} className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-900 dark:bg-red-950 dark:text-red-200">
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    {log.notes && <p className="line-clamp-3 whitespace-pre-line text-muted-foreground">{log.notes}</p>}

                    {(log.extra_medications || log.photo_paths.length > 0) && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        {log.extra_medications && (
                          <span className="flex items-center gap-1">
                            <Pill className="size-3.5" /> {log.extra_medications}
                          </span>
                        )}
                        {log.photo_paths.length > 0 && (
                          <span className="flex items-center gap-1">
                            <Camera className="size-3.5" /> {log.photo_paths.length}{' '}
                            {log.photo_paths.length === 1 ? 'photo' : 'photos'}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          {days.length > shown && (
            <Button variant="ghost" size="sm" className="self-center" onClick={() => setShown((n) => n + PAGE)}>
              Show older days
            </Button>
          )}
        </CardContent>
      )}
    </Card>
  )
}

export default LogTimeline
