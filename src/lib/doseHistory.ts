import type { Tables } from './database.types'
import { addDays, todayISO } from './dates'
import { supabase } from './supabase'

type MedicationWithLogs = Tables<'medications'> & {
  medication_schedules: (Tables<'medication_schedules'> & { dose_logs: Tables<'dose_logs'>[] })[]
}

// One dose that was due on a day, and whether it was given
export type DoseEntry = {
  scheduleId: string
  name: string
  dose: string // '12 mg', or ''
  time: string // 'HH:MM'
  given: { at: string; by: string | null } | null
}

export type DayDoses = {
  date: string
  doses: DoseEntry[]
  givenCount: number
}

// Every medication (stopped ones too), with its schedule times and the dose logs between from and to
async function loadMedicationsWithLogs(petId: string, from: string, to: string): Promise<MedicationWithLogs[]> {
  const { data, error } = await supabase
    .from('medications')
    .select('*, medication_schedules(*, dose_logs(*))')
    .eq('pet_id', petId)
    .gte('medication_schedules.dose_logs.log_date', from)
    .lte('medication_schedules.dose_logs.log_date', to)
  if (error) throw error
  return data
}

// Was this medication being given on that day?
// Stopped medications from before the stop date was recorded have no end date;
// for those we only know the days a dose was actually ticked.
function wasDue(med: MedicationWithLogs, date: string) {
  if (med.start_date && date < med.start_date) return false
  if (med.end_date && date > med.end_date) return false
  return med.active || med.end_date !== null
}

// Day by day from `from` to `to` (never past today): which doses were due and which were given
export async function loadDoseHistory(petId: string, from: string, to: string): Promise<DayDoses[]> {
  const today = todayISO()
  const last = to < today ? to : today
  const medications = await loadMedicationsWithLogs(petId, from, last)

  const days: DayDoses[] = []
  for (let date = from; date <= last; date = addDays(date, 1)) {
    const doses: DoseEntry[] = []
    for (const med of medications) {
      for (const schedule of med.medication_schedules) {
        const log = schedule.dose_logs.find((l) => l.log_date === date)
        if (!log && !wasDue(med, date)) continue
        doses.push({
          scheduleId: schedule.id,
          name: med.name,
          dose: med.dose_amount !== null ? `${med.dose_amount} ${med.dose_unit ?? ''}`.trim() : '',
          time: schedule.time_of_day.slice(0, 5),
          given: log ? { at: log.given_at, by: log.given_by } : null,
        })
      }
    }
    doses.sort((a, b) => a.time.localeCompare(b.time))
    days.push({ date, doses, givenCount: doses.filter((d) => d.given).length })
  }
  return days
}

// A past day with nothing ticked at all most likely means nobody used the app that
// day, not that every dose was skipped, so it's "not recorded" instead of "missed"
export function notRecorded(day: DayDoses) {
  return day.doses.length > 0 && day.givenCount === 0 && day.date < todayISO()
}

// Doses due before now that weren't given (today's later doses aren't "missed" yet)
export function missedDoses(day: DayDoses) {
  if (notRecorded(day)) return []
  const today = todayISO()
  const nowTime = new Date().toTimeString().slice(0, 5)
  return day.doses.filter((d) => !d.given && (day.date < today || d.time <= nowTime))
}
