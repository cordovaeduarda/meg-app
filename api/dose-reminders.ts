import { handleSchedule } from '@vercel/schedules'
import { sendEventReminders, sendRefillAlerts } from './_lib/other-reminders.js'
import { adminClient, sendToUsers } from './_lib/push.js'

// Doses are set in Brazil time, so "now" is worked out there too
const TIME_ZONE = 'America/Sao_Paulo'
// A dose is reminded once it's due, and only if it's at most this late:
// if the scheduler skipped a run, we still catch up, but we don't remind
// about the morning dose in the evening.
const MAX_LATE_MINUTES = 180

function nowInBrazil(date: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  )
  return {
    today: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  }
}

// '08:30:00' → 510
function toMinutes(time: string) {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/**
 * Runs every 15 minutes, called only by Vercel's scheduler (no public URL).
 * Sends three kinds of reminder to everyone who shares the pet, on every
 * device where they turned reminders on: doses due and not ticked yet,
 * medications running low, and vet visits / vaccines tomorrow.
 */
export const POST = handleSchedule(async (meta) => {
  const db = adminClient()
  const now = new Date()
  const { today, minutes } = nowInBrazil(now)
  const { today: tomorrow } = nowInBrazil(new Date(now.getTime() + 24 * 60 * 60 * 1000))

  const doses = await sendDoseReminders(db, today, minutes)
  const refills = await sendRefillAlerts(db)
  const events = await sendEventReminders(db, tomorrow, minutes)
  console.log(
    `reminders (${meta.executionId}): doses ${doses.sent}/${doses.due}, refills ${refills.sent}/${refills.low}, events ${events.sent}/${events.due}`,
  )
})

async function sendDoseReminders(db: ReturnType<typeof adminClient>, today: string, minutes: number) {

  // Active medications for today, with each schedule and today's dose log (if ticked)
  const { data: medications, error } = await db
    .from('medications')
    .select('id, pet_id, name, dose_amount, dose_unit, medication_schedules(id, time_of_day, dose_logs(id))')
    .eq('active', true)
    .lte('start_date', today)
    .or(`end_date.is.null,end_date.gte.${today}`)
    .eq('medication_schedules.dose_logs.log_date', today)
  if (error) throw error

  const due = medications.flatMap((med) =>
    med.medication_schedules
      .filter((s) => {
        const late = minutes - toMinutes(s.time_of_day)
        return late >= 0 && late <= MAX_LATE_MINUTES && s.dose_logs.length === 0
      })
      .map((s) => ({ med, schedule: s })),
  )
  if (due.length === 0) return { due: 0, sent: 0 }

  // Claim each reminder before sending: the insert only succeeds once per
  // dose per day, so a repeated run never sends the same reminder twice
  const { data: claimed, error: claimError } = await db
    .from('dose_reminders_sent')
    .upsert(
      due.map(({ schedule }) => ({ schedule_id: schedule.id, log_date: today })),
      { onConflict: 'schedule_id,log_date', ignoreDuplicates: true },
    )
    .select('schedule_id')
  if (claimError) throw claimError
  const claimedIds = new Set(claimed.map((c) => c.schedule_id))
  const toSend = due.filter(({ schedule }) => claimedIds.has(schedule.id))

  // Who shares each pet
  const petIds = [...new Set(toSend.map(({ med }) => med.pet_id))]
  const { data: members, error: membersError } = await db
    .from('pet_members')
    .select('pet_id, user_id')
    .in('pet_id', petIds)
  if (membersError) throw membersError

  // One notification per time, however many medications are due then
  const groups = new Map<string, { petId: string; time: string; doses: string[] }>()
  for (const { med, schedule } of toSend) {
    const time = schedule.time_of_day.slice(0, 5)
    const key = `${med.pet_id}-${time}`
    const group = groups.get(key) ?? { petId: med.pet_id, time, doses: [] }
    const amount = med.dose_amount !== null ? ` ${med.dose_amount} ${med.dose_unit ?? ''}`.trimEnd() : ''
    group.doses.push(`${med.name}${amount}`)
    groups.set(key, group)
  }

  let sent = 0
  for (const [key, { petId, time, doses }] of groups) {
    const userIds = members.filter((m) => m.pet_id === petId).map((m) => m.user_id)
    sent += await sendToUsers(userIds, {
      title: `Meds at ${time}`,
      body: doses.join(', '),
      url: '/',
      tag: `doses-${key}`,
    })
  }
  return { due: toSend.length, sent }
}
