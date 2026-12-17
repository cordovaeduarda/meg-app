import { handleSchedule } from '@vercel/schedules'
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
 * Finds doses that are due and not ticked yet, and notifies everyone who
 * shares that pet, on every device where they turned reminders on.
 */
export const POST = handleSchedule(async (meta) => {
  const db = adminClient()
  const { today, minutes } = nowInBrazil(new Date())

  // Active medications for today, with each schedule and today's dose log (if ticked)
  const { data: medications, error } = await db
    .from('medications')
    .select('id, pet_id, name, dose_amount, dose_unit, pets(name), medication_schedules(id, time_of_day, dose_logs(id))')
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
  if (due.length === 0) {
    console.log(`dose-reminders: nothing due (${meta.executionId})`)
    return
  }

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

  let sent = 0
  for (const { med, schedule } of toSend) {
    const userIds = members.filter((m) => m.pet_id === med.pet_id).map((m) => m.user_id)
    const dose = med.dose_amount !== null ? `${med.dose_amount} ${med.dose_unit ?? ''}`.trim() : ''
    const time = schedule.time_of_day.slice(0, 5)
    sent += await sendToUsers(userIds, {
      title: `💊 ${med.name} for ${med.pets?.name ?? 'your pet'}`,
      body: `${dose ? `${dose} · ` : ''}${time} dose. Tap to tick it off.`,
      url: '/',
      tag: `dose-${schedule.id}`,
    })
  }
  console.log(`dose-reminders: ${toSend.length} due, ${sent} notifications sent (${meta.executionId})`)
})
