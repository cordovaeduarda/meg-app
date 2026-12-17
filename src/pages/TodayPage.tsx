import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Pill, Plus, Wallet } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import ExpenseDialog from '@/components/expenses/ExpenseDialog'
import ComingUpCard from '@/components/vet/ComingUpCard'
import { usePet } from '@/lib/pet-context'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { appendNote } from '@/lib/dailyLogs'
import { currentMonth, formatMonth, todayISO } from '@/lib/dates'
import { formatMoney, loadMonthTotal } from '@/lib/expenses'
import { loadTodayDoses, markDoseGiven, unmarkDose, type TodayDose } from '@/lib/doses'
import { errorMessage } from '@/lib/errors'

function TodayPage() {
  const pet = usePet()
  // null = still loading, [] = loaded but nothing to give today
  const [doses, setDoses] = useState<TodayDose[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null) // a scheduleId, or null
  // Kept apart from `error`: a failed tick shows a message but keeps the list visible
  const [saveError, setSaveError] = useState<string | null>(null)
  const navigate = useNavigate()
  // null = still loading (or failed: the card then shows a dash)
  const [monthTotal, setMonthTotal] = useState<number | null>(null)
  const [addingExpense, setAddingExpense] = useState(false)
  const [note, setNote] = useState('')
  const [noteSaving, setNoteSaving] = useState(false)
  const [noteStatus, setNoteStatus] = useState<{ ok: boolean; text: string } | null>(null)

  const loadDoses = useCallback(async () => {
    try {
      setDoses(await loadTodayDoses(pet.id, todayISO()))
    } catch (err) {
      setError(errorMessage(err, 'Could not load doses'))
    }
  }, [pet.id])

  useEffect(() => {
    void loadDoses()
  }, [loadDoses])

  const loadTotal = useCallback(async () => {
    try {
      setMonthTotal(await loadMonthTotal(pet.id, currentMonth()))
    } catch (err) {
      console.error(err)
    }
  }, [pet.id])

  useEffect(() => {
    void loadTotal()
  }, [loadTotal])

  // Adds the note to today's log, with the time in front
  async function saveNote(event: FormEvent) {
    event.preventDefault()
    if (!note.trim()) return
    setNoteSaving(true)
    setNoteStatus(null)
    try {
      await appendNote(pet.id, todayISO(), note)
      setNote('')
      setNoteStatus({ ok: true, text: "Added to today's log" })
    } catch (err) {
      setNoteStatus({ ok: false, text: errorMessage(err, 'Could not save the note') })
    } finally {
      setNoteSaving(false)
    }
  }

  // While loading, count as an empty list so the summary shows 0/0
  const list = doses ?? []
  const givenCount = list.filter((dose) => dose.given).length
  // Guard against 0/0 = NaN when there's nothing to give today
  const progress = list.length > 0 ? (givenCount / list.length) * 100 : 0
  const today = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })

  async function toggleDose(dose: TodayDose) {
    // One save at a time: a quick double tap would insert the same dose twice
    if (savingId !== null) return

    setSavingId(dose.scheduleId)
    setSaveError(null)

    try {
      if (dose.given) {
        await unmarkDose(dose.scheduleId, todayISO())
      } else {
        await markDoseGiven(dose.scheduleId, todayISO())
      }
      await loadDoses() // refresh, so the boxes show what's really saved
    } catch (err) {
      console.error(err)
      setSaveError(errorMessage(err, 'Could not save the dose'))
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={today} title={`${pet.name}'s day`} />

      <section className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent>
            <p className="text-xs tracking-wide text-muted-foreground uppercase">
              Doses today
            </p>
            <p className="text-3xl font-semibold tracking-tight">
              {givenCount}/{list.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs tracking-wide text-muted-foreground uppercase">
              Spent in {formatMonth(currentMonth(), true)}
            </p>
            <p className="text-3xl font-semibold tracking-tight">
              {monthTotal === null ? '–' : formatMoney(monthTotal)}
            </p>
          </CardContent>
        </Card>
      </section>

      <ComingUpCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Pill className="size-4" /> Medications
          </CardTitle>
          <CardDescription>Tap a dose once it's given</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {error ? (
            <p className="text-sm text-destructive">
              Couldn't load today's doses: {error}
            </p>
          ) : doses === null ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : doses.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No doses for {pet.name} today.
            </p>
          ) : (
            <>
              <Progress value={progress} />
              {saveError && (
                <p className="text-sm text-destructive">
                  Couldn't save: {saveError}
                </p>
              )}
              <ul className="flex flex-col gap-3">
                {doses.map((dose) => (
                  <li key={dose.scheduleId}>
                    <label className="flex items-center gap-3">
                      <Checkbox
                        checked={dose.given}
                        disabled={savingId === dose.scheduleId}
                        onCheckedChange={() => void toggleDose(dose)}
                      />
                      <span className="flex-1">
                        <span className="font-medium">{dose.name}</span>{' '}
                        <span className="text-muted-foreground">{dose.dose}</span>
                      </span>
                      <Badge variant="secondary">{dose.time}</Badge>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Quick note</CardTitle>
          <CardDescription>Appetite, mood, anything for the vet</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <form onSubmit={saveNote} className="flex gap-2">
            <Input
              aria-label="Quick note"
              placeholder="Ate everything, very playful…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button type="submit" disabled={noteSaving || !note.trim()}>
              <Plus /> {noteSaving ? 'Saving…' : 'Save'}
            </Button>
          </form>
          {noteStatus && (
            <p className={noteStatus.ok ? 'text-sm text-muted-foreground' : 'text-sm text-destructive'}>
              {noteStatus.text}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => setAddingExpense(true)}>
          <Wallet /> Add expense
        </Button>
        <Button variant="outline" className="flex-1" onClick={() => navigate('/log')}>
          View history
        </Button>
      </div>

      <ExpenseDialog
        editing={addingExpense ? 'new' : null}
        onClose={() => setAddingExpense(false)}
        onSaved={() => void loadTotal()}
      />
    </div>
  )
}

export default TodayPage
