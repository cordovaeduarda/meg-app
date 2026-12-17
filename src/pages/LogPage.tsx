import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react'
import { Link } from 'react-router'
import PageHeader from '@/components/PageHeader'
import LogForm from '@/components/log/LogForm'
import LogHistory from '@/components/log/LogHistory'
import { Button } from '@/components/ui/button'
import { usePet } from '@/lib/pet-context'
import { loadDailyLog, type DailyLog } from '@/lib/dailyLogs'
import { addDays, formatDay, todayISO } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'

function LogPage() {
  const pet = usePet()
  // The day being shown; the arrows move it
  const [date, setDate] = useState(todayISO())
  //undefined = still loading
  //null = loaded, nobody has logged that day
  //a DailyLog object = loaded, and the log exists
  const [log, setLog] = useState<DailyLog | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  // Bumped after each save so the history card reloads
  const [savedCount, setSavedCount] = useState(0)

  const loadLog = useCallback(async () => {
    try {
      setError(null)
      setLog(await loadDailyLog(pet.id, date))
    } catch (err) {
      setError(errorMessage(err, 'Could not load the daily log'))
    }
  }, [pet.id, date])

  useEffect(() => {
    void loadLog()
  }, [loadLog])

  function changeDay(days: number) {
    setLog(undefined) // "Loading…" instead of showing the previous day's form
    setDate((d) => addDays(d, days))
  }

  const isToday = date === todayISO()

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

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous day" onClick={() => changeDay(-1)}>
          <ChevronLeft />
        </Button>
        <p className="font-medium">{formatDay(date)}</p>
        {/* No logging the future */}
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next day"
          disabled={isToday}
          onClick={() => changeDay(1)}
        >
          <ChevronRight />
        </Button>
      </div>

      {/* error first: if loading failed, log stays undefined and we'd show "Loading…" forever */}
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : log === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        // Covers both null (empty form) and a loaded log (filled form).
        // key={date}: a different day throws this form away and starts a fresh one
        <LogForm key={date} log={log} date={date} onSaved={() => setSavedCount((n) => n + 1)} />
      )}

      <LogHistory refreshKey={savedCount} />
    </div>
  )
}

export default LogPage
