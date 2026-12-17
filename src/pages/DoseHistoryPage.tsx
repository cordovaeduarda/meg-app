import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { addMonths, currentMonth, formatDay, formatMonth, monthBounds, todayISO } from '@/lib/dates'
import { loadDoseHistory, missedDoses, notRecorded, type DayDoses } from '@/lib/doseHistory'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'
import { supabase } from '@/lib/supabase'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

// Color of a day in the calendar
function dayStatus(day: DayDoses) {
  if (day.doses.length === 0) return 'none'
  if (notRecorded(day)) return 'unrecorded'
  const missed = missedDoses(day).length
  if (missed === 0) return day.givenCount === day.doses.length ? 'all' : 'pending'
  return day.givenCount === 0 ? 'missed' : 'some'
}

const STATUS_STYLE: Record<string, string> = {
  none: 'text-muted-foreground',
  unrecorded: 'border border-dashed border-muted-foreground/40 text-muted-foreground',
  all: 'bg-emerald-600 text-white',
  pending: 'bg-muted text-foreground',
  some: 'bg-amber-400 text-black',
  missed: 'bg-red-600 text-white',
}

function DoseHistoryPage() {
  const pet = usePet()
  const [month, setMonth] = useState(currentMonth())
  const [days, setDays] = useState<DayDoses[] | null>(null)
  const [selected, setSelected] = useState(todayISO())
  const [people, setPeople] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setError(null)
      const { from, to } = monthBounds(month)
      setDays(await loadDoseHistory(pet.id, from, to))
    } catch (err) {
      setError(errorMessage(err, 'Could not load the dose history'))
    }
  }, [pet.id, month])

  useEffect(() => {
    void load()
  }, [load])

  // Emails of everyone sharing the pet, to show who ticked each dose
  useEffect(() => {
    supabase.rpc('list_pet_members', { p_pet_id: pet.id }).then(({ data }) => {
      setPeople(new Map((data ?? []).map((m) => [m.user_id, m.is_me ? 'you' : m.email.split('@')[0]])))
    })
  }, [pet.id])

  function changeMonth(months: number) {
    const next = addMonths(month, months)
    setDays(null)
    setMonth(next)
    // Select today in the current month, otherwise the month's last day
    setSelected(next === currentMonth() ? todayISO() : monthBounds(next).to)
  }

  const { from } = monthBounds(month)
  const leadingBlanks = new Date(`${from}T12:00`).getDay() // 0 = Sunday
  const selectedDay = days?.find((d) => d.date === selected)
  const monthGiven = days?.reduce((n, d) => n + d.givenCount, 0) ?? 0
  const monthMissed = days?.reduce((n, d) => n + missedDoses(d).length, 0) ?? 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Medications"
        title="Dose history"
        action={
          <Button variant="ghost" asChild>
            <Link to="/meds">
              <ArrowLeft /> Meds
            </Link>
          </Button>
        }
      />

      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => changeMonth(-1)}>
          <ChevronLeft />
        </Button>
        <p className="font-medium">{formatMonth(month)}</p>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next month"
          disabled={month === currentMonth()}
          onClick={() => changeMonth(1)}
        >
          <ChevronRight />
        </Button>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : days === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">
                {monthGiven} {monthGiven === 1 ? 'dose' : 'doses'} given
                {monthMissed > 0 && `, ${monthMissed} missed`}
              </p>
              <div className="mx-auto grid w-full max-w-sm grid-cols-7 gap-1 text-center text-sm">
                {WEEKDAYS.map((w, i) => (
                  <span key={i} className="text-xs text-muted-foreground">
                    {w}
                  </span>
                ))}
                {Array.from({ length: leadingBlanks }, (_, i) => (
                  <span key={`blank-${i}`} />
                ))}
                {days.map((day) => (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => setSelected(day.date)}
                    aria-label={`${formatDay(day.date)}: ${day.givenCount} of ${day.doses.length} given`}
                    aria-pressed={day.date === selected}
                    className={cn(
                      'flex aspect-square cursor-pointer items-center justify-center rounded-full font-medium',
                      STATUS_STYLE[dayStatus(day)],
                      day.date === selected && 'ring-2 ring-foreground ring-offset-2 ring-offset-card',
                    )}
                  >
                    {Number(day.date.slice(8))}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-emerald-600" /> All given</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-amber-400" /> Some missed</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-red-600" /> Missed</span>
                <span className="flex items-center gap-1"><span className="size-2.5 rounded-full border border-dashed border-muted-foreground/60" /> Nothing ticked</span>
              </div>
            </CardContent>
          </Card>

          {selectedDay && (
            <Card>
              <CardHeader>
                <CardTitle>{formatDay(selectedDay.date)}</CardTitle>
              </CardHeader>
              <CardContent>
                {selectedDay.doses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No doses that day.</p>
                ) : notRecorded(selectedDay) ? (
                  <p className="text-sm text-muted-foreground">
                    Nothing was ticked that day, so there's no record of which doses were given.
                  </p>
                ) : (
                  <ul className="flex flex-col divide-y">
                    {selectedDay.doses.map((dose) => {
                      const missed = !dose.given && missedDoses(selectedDay).includes(dose)
                      return (
                        <li key={dose.scheduleId} className="flex items-center gap-3 py-2">
                          {dose.given ? (
                            <Check className="size-4 shrink-0 text-emerald-600" />
                          ) : (
                            <X className={cn('size-4 shrink-0', missed ? 'text-red-600' : 'text-muted-foreground')} />
                          )}
                          <div className="min-w-0 flex-1">
                            <p>
                              <span className="font-medium">{dose.name}</span>{' '}
                              <span className="text-muted-foreground">{dose.dose}</span>
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {dose.given
                                ? `Given at ${new Date(dose.given.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` +
                                  (dose.given.by && people.get(dose.given.by) ? ` by ${people.get(dose.given.by)}` : '')
                                : missed
                                  ? 'Not given'
                                  : 'Not due yet'}
                            </p>
                          </div>
                          <Badge variant="secondary">{dose.time}</Badge>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

export default DoseHistoryPage
