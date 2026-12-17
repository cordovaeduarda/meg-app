import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, FileText, History, Plus } from 'lucide-react'
import { Link } from 'react-router'
import PageHeader from '@/components/PageHeader'
import ResponsiveDialog from '@/components/ResponsiveDialog'
import CareEventForm from '@/components/vet/CareEventForm'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatEventWhen, KIND_EMOJI, loadCareEvents, type CareEvent, type EventKind } from '@/lib/careEvents'
import { formatDay } from '@/lib/dates'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'

function EventList({ events, onSelect }: { events: CareEvent[]; onSelect: (event: CareEvent) => void }) {
  return (
    <ul className="flex flex-col divide-y">
      {events.map((event) => (
        <li key={event.id}>
          <button
            type="button"
            onClick={() => onSelect(event)}
            className="flex w-full cursor-pointer items-start gap-3 py-2.5 text-left"
          >
            <span aria-hidden className="text-lg leading-6">
              {KIND_EMOJI[event.kind as EventKind] ?? '📅'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{event.title}</p>
              <p className="text-sm text-muted-foreground">{formatEventWhen(event, formatDay)}</p>
              {event.notes && <p className="line-clamp-2 text-sm text-muted-foreground">{event.notes}</p>}
            </div>
          </button>
        </li>
      ))}
    </ul>
  )
}

function VetPage() {
  const pet = usePet()
  const [events, setEvents] = useState<{ upcoming: CareEvent[]; past: CareEvent[] } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<CareEvent | 'new' | null>(null)

  const load = useCallback(async () => {
    try {
      setEvents(await loadCareEvents(pet.id))
    } catch (err) {
      setError(errorMessage(err, 'Could not load'))
    }
  }, [pet.id])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Health"
        title="Vet & vaccines"
        action={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/report">
                <FileText /> Report
              </Link>
            </Button>
            <Button onClick={() => setEditing('new')}>
              <Plus /> Add
            </Button>
          </div>
        }
      />

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : events === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-4" /> Coming up
              </CardTitle>
              <CardDescription>
                Reminders go out the day before, to everyone with reminders on.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {events.upcoming.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing scheduled for {pet.name}.</p>
              ) : (
                <EventList events={events.upcoming} onSelect={setEditing} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4" /> Past
              </CardTitle>
            </CardHeader>
            <CardContent>
              {events.past.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Add past vaccines and visits too, so their dates are here when the vet asks.
                </p>
              ) : (
                <EventList events={events.past} onSelect={setEditing} />
              )}
            </CardContent>
          </Card>
        </>
      )}

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(open) => { if (!open) setEditing(null) }}
        title={editing === 'new' ? 'Add to the calendar' : 'Edit'}
        description={editing === 'new' ? 'A vet visit, vaccine, deworming…' : 'Change it, or delete it.'}
      >
        {editing !== null && (
          <CareEventForm
            key={editing === 'new' ? 'new' : editing.id}
            event={editing === 'new' ? undefined : editing}
            onSaved={() => {
              setEditing(null)
              void load()
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </ResponsiveDialog>
    </div>
  )
}

export default VetPage
