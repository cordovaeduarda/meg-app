// The reminders that aren't doses: running low on a medication, and vet
// visits / vaccines tomorrow. Called from the same 15-minute job.
import { adminClient, sendToUsers } from './push.js'

type Db = ReturnType<typeof adminClient>

// Running low = the stock lasts this many days or fewer
const LOW_STOCK_DAYS = 5
// Day-before reminders go out from this time (minutes after midnight), not at midnight
const EVENT_REMINDER_FROM = 9 * 60

const EVENT_EMOJI: Record<string, string> = {
  vet: '🩺',
  exam: '🧪',
  vaccine: '💉',
  deworming: '🪱',
  grooming: '✂️',
  other: '📅',
}

// Everyone who shares each of these pets
async function membersByPet(db: Db, petIds: string[]) {
  const byPet = new Map<string, string[]>()
  if (petIds.length === 0) return byPet
  const { data, error } = await db.from('pet_members').select('pet_id, user_id').in('pet_id', petIds)
  if (error) throw error
  for (const m of data) byPet.set(m.pet_id, [...(byPet.get(m.pet_id) ?? []), m.user_id])
  return byPet
}

export async function sendRefillAlerts(db: Db) {
  const { data: medications, error } = await db
    .from('medications')
    .select('id, pet_id, name, stock_left, units_per_dose, pets(name), medication_schedules(id)')
    .eq('active', true)
    .not('stock_left', 'is', null)
    .is('refill_alerted_at', null)
  if (error) throw error

  const low = medications
    .map((med) => {
      const perDay = med.units_per_dose * med.medication_schedules.length
      return { med, days: perDay > 0 ? Math.floor(med.stock_left! / perDay) : null }
    })
    .filter((x): x is { med: (typeof medications)[number]; days: number } => x.days !== null && x.days <= LOW_STOCK_DAYS)

  const members = await membersByPet(db, [...new Set(low.map(({ med }) => med.pet_id))])
  let sent = 0
  for (const { med, days } of low) {
    // Claim it first, so two runs never send the same alert; a refill clears it (database trigger)
    const { data: claimed, error: claimError } = await db
      .from('medications')
      .update({ refill_alerted_at: new Date().toISOString() })
      .eq('id', med.id)
      .is('refill_alerted_at', null)
      .select('id')
    if (claimError) throw claimError
    if (claimed.length === 0) continue

    const left = med.stock_left!.toLocaleString('pt-BR')
    sent += await sendToUsers(members.get(med.pet_id) ?? [], {
      title: `🛒 ${med.name} is running low`,
      body: `${left} left for ${med.pets?.name ?? 'your pet'}: ${days === 0 ? 'runs out today' : `about ${days} ${days === 1 ? 'day' : 'days'}`}. Time to buy more.`,
      url: '/meds',
      tag: `refill-${med.id}`,
    })
  }
  return { low: low.length, sent }
}

export async function sendEventReminders(db: Db, tomorrow: string, minutesNow: number) {
  if (minutesNow < EVENT_REMINDER_FROM) return { due: 0, sent: 0 }

  const { data: events, error } = await db
    .from('care_events')
    .select('id, pet_id, kind, title, event_time, pets(name)')
    .eq('event_date', tomorrow)
    .is('reminded_at', null)
  if (error) throw error

  const members = await membersByPet(db, [...new Set(events.map((e) => e.pet_id))])
  let sent = 0
  for (const event of events) {
    const { data: claimed, error: claimError } = await db
      .from('care_events')
      .update({ reminded_at: new Date().toISOString() })
      .eq('id', event.id)
      .is('reminded_at', null)
      .select('id')
    if (claimError) throw claimError
    if (claimed.length === 0) continue

    const time = event.event_time ? ` at ${event.event_time.slice(0, 5)}` : ''
    sent += await sendToUsers(members.get(event.pet_id) ?? [], {
      title: `${EVENT_EMOJI[event.kind] ?? '📅'} Tomorrow: ${event.title}`,
      body: `${event.pets?.name ?? 'Your pet'}${time}. Tap to see the details.`,
      url: '/health',
      tag: `event-${event.id}`,
    })
  }
  return { due: events.length, sent }
}
