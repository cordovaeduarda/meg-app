import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { CalendarClock } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatEventWhen, KIND_EMOJI, loadNextEvents, type CareEvent, type EventKind } from '@/lib/careEvents'
import { addDays, formatDay, todayISO } from '@/lib/dates'
import { usePet } from '@/lib/pet-context'

// Vet visits and vaccines in the next week; hidden when there are none
function ComingUpCard() {
  const pet = usePet()
  const [events, setEvents] = useState<CareEvent[]>([])

  useEffect(() => {
    loadNextEvents(pet.id, addDays(todayISO(), 7))
      .then(setEvents)
      .catch((err) => console.error(err))
  }, [pet.id])

  if (events.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="size-4" /> Coming up
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2">
          {events.map((event) => (
            <li key={event.id}>
              <Link to="/health" className="flex items-center gap-3">
                <span aria-hidden>{KIND_EMOJI[event.kind as EventKind] ?? '📅'}</span>
                <span className="flex-1 font-medium">{event.title}</span>
                <span className="text-sm text-muted-foreground">{formatEventWhen(event, formatDay)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export default ComingUpCard
