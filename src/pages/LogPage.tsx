import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react'
import { Link } from 'react-router'
import PageHeader from '@/components/PageHeader'
import LogForm from '@/components/log/LogForm'
import LogTimeline from '@/components/log/LogTimeline'
import LogTrends, { WEIGHT_DAYS } from '@/components/log/LogTrends'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { usePet } from '@/lib/pet-context'
import { loadDailyLog, loadLogsSince, type DailyLog, type LogSummary } from '@/lib/dailyLogs'
import { addDays, formatDay, todayISO } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'

function LogPage() {
  const pet = usePet()
  // The day being shown in the form; the arrows and the Recent days list change it
  const [date, setDate] = useState(todayISO())
  //undefined = still loading
  //null = loaded, nobody has logged that day
  //a DailyLog object = loaded, and the log exists
  const [log, setLog] = useState<DailyLog | null | undefined>(undefined)
  // The last 90 days, for Recent days and Trends; reloaded after each save
  const [recent, setRecent] = useState<LogSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadLog = useCallback(async () => {
    try {
      setError(null)
      setLog(await loadDailyLog(pet.id, date))
    } catch (err) {
      setError(errorMessage(err, 'Could not load the daily log'))
    }
  }, [pet.id, date])

  const loadRecent = useCallback(async () => {
    try {
      setRecent(await loadLogsSince(pet.id, addDays(todayISO(), -(WEIGHT_DAYS - 1))))
    } catch (err) {
      setError(errorMessage(err, 'Could not load the history'))
    }
  }, [pet.id])

  useEffect(() => {
    void loadLog()
  }, [loadLog])

  useEffect(() => {
    void loadRecent()
  }, [loadRecent])

  function goTo(day: string) {
    if (day === date) return
    setLog(undefined) // "Loading…" instead of showing the previous day's form
    setDate(day)
  }

  const today = todayISO()
  const isToday = date === today

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Daily notes"
        title={`${pet.name}'s log`}
        action={
          <Button variant="outline" asChild>
            <Link to="/report">
              <FileText /> Vet report
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => goTo(addDays(date, -1))}>
            <ChevronLeft />
          </Button>
          <div className="text-center">
            <p className="font-semibold">{formatDay(date)}</p>
            {!isToday && (
              <button type="button" className="cursor-pointer text-xs text-muted-foreground underline" onClick={() => goTo(today)}>
                Back to today
              </button>
            )}
          </div>
          {/* No logging the future */}
          <Button variant="ghost" size="icon" aria-label="Next day" disabled={isToday} onClick={() => goTo(addDays(date, 1))}>
            <ChevronRight />
          </Button>
        </CardHeader>
        <CardContent>
          {/* error first: if loading failed, log stays undefined and we'd show "Loading…" forever */}
          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : log === undefined ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : (
            // key={date}: a different day throws this form away and starts a fresh one
            <LogForm key={date} log={log} date={date} onSaved={() => void loadRecent()} />
          )}
        </CardContent>
      </Card>

      {recent && (
        <>
          <LogTimeline
            logs={recent}
            selected={date}
            onSelect={(day) => {
              goTo(day)
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
          />
          <LogTrends logs={recent} />
        </>
      )}
    </div>
  )
}

export default LogPage
