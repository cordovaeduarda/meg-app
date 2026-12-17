import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  createCareEvents,
  deleteCareEvent,
  EVENT_KINDS,
  KIND_EMOJI,
  KIND_LABELS,
  updateCareEvent,
  type CareEvent,
  type EventKind,
} from '@/lib/careEvents'
import { addMonthsToDate, formatDay, todayISO } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'

// "Add the next one too": vaccines and deworming repeat
const REPEATS = [
  { months: 0, label: "Doesn't repeat" },
  { months: 1, label: 'In 1 month' },
  { months: 3, label: 'In 3 months' },
  { months: 6, label: 'In 6 months' },
  { months: 12, label: 'In 1 year' },
]

type CareEventFormProps = {
  event?: CareEvent // given → edit mode
  onSaved: () => void
  onCancel: () => void
}

function CareEventForm({ event, onSaved, onCancel }: CareEventFormProps) {
  const pet = usePet()
  const [kind, setKind] = useState<EventKind>((event?.kind as EventKind) ?? 'vet')
  const [title, setTitle] = useState(event?.title ?? '')
  const [date, setDate] = useState(event?.event_date ?? todayISO())
  const [time, setTime] = useState(event?.event_time?.slice(0, 5) ?? '')
  const [notes, setNotes] = useState(event?.notes ?? '')
  const [repeatMonths, setRepeatMonths] = useState(0)
  const [loading, setLoading] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    const fields = {
      kind,
      title: title.trim() || KIND_LABELS[kind],
      event_date: date,
      event_time: time || null,
      notes: notes.trim() || null,
    }
    try {
      if (event) {
        await updateCareEvent(event.id, fields)
      } else {
        const events = [{ ...fields, pet_id: pet.id }]
        // The next one: same kind and title, no time or notes yet
        if (repeatMonths > 0) {
          events.push({ ...fields, pet_id: pet.id, event_date: addMonthsToDate(date, repeatMonths), event_time: null, notes: null })
        }
        await createCareEvents(events)
      }
      onSaved()
    } catch (err) {
      setError(errorMessage(err, 'Could not save'))
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete() {
    if (!event) return
    if (!confirmingDelete) {
      setConfirmingDelete(true)
      return
    }
    setLoading(true)
    try {
      await deleteCareEvent(event.id)
      onSaved()
    } catch (err) {
      setError(errorMessage(err, 'Could not delete'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">What</legend>
        <div className="flex flex-wrap gap-2">
          {EVENT_KINDS.map((k) => (
            <Button
              key={k}
              type="button"
              size="sm"
              variant={kind === k ? 'default' : 'outline'}
              aria-pressed={kind === k}
              className="rounded-full"
              onClick={() => setKind(k)}
            >
              {kind === k ? <Check /> : <span aria-hidden>{KIND_EMOJI[k]}</span>}
              {KIND_LABELS[k]}
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2">
        <Label htmlFor="event-title">Title</Label>
        <Input
          id="event-title"
          placeholder={kind === 'vaccine' ? 'V10, rabies…' : kind === 'vet' ? 'Cardiologist check-up' : KIND_LABELS[kind]}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="event-date">Date</Label>
          <Input id="event-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="event-time">Time (optional)</Label>
          <Input id="event-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </div>

      {!event && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="repeat">Add the next one too</Label>
          <select
            id="repeat"
            value={repeatMonths}
            onChange={(e) => setRepeatMonths(Number(e.target.value))}
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-base md:text-sm"
          >
            {REPEATS.map((r) => (
              <option key={r.months} value={r.months}>
                {r.label}
                {r.months > 0 && date ? ` (${formatDay(addMonthsToDate(date, r.months))})` : ''}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor="event-notes">Notes (optional)</Label>
        <Textarea
          id="event-notes"
          placeholder="Clinic, what the vet said, what to bring…"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {event && (
          <Button type="button" variant="destructive" className="sm:mr-auto" disabled={loading} onClick={() => void handleDelete()}>
            {confirmingDelete ? 'Tap again to delete' : 'Delete'}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={loading}>
          {loading ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  )
}

export default CareEventForm
