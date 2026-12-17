// Everything the vet report shows, for one period, loaded in one go
import { loadCareEventsBetween } from './careEvents'
import type { DailyLog } from './dailyLogs'
import { loadDoseHistory, missedDoses, notRecorded, type DoseEntry } from './doseHistory'
import { loadExpensesBetween, sumAmounts } from './expenses'
import type { MedicationWithSchedules } from './medications'
import { supabase } from './supabase'

export type ReportData = Awaited<ReturnType<typeof loadReport>>

export async function loadReport(petId: string, from: string, to: string) {
  const [medications, logs, doseDays, events, expenses] = await Promise.all([
    loadActiveMedications(petId),
    loadLogsBetween(petId, from, to),
    loadDoseHistory(petId, from, to),
    loadCareEventsBetween(petId, from, to),
    loadExpensesBetween(petId, from, to),
  ])

  // Doses, counting only days where doses were recorded at all
  const recordedDays = doseDays.filter((d) => !notRecorded(d))
  const dosesGiven = recordedDays.reduce((n, d) => n + d.givenCount, 0)
  const missed: (DoseEntry & { date: string })[] = doseDays.flatMap((d) =>
    missedDoses(d).map((dose) => ({ ...dose, date: d.date })),
  )
  // Due so far: given or missed (today's later doses aren't due yet)
  const dosesDue = dosesGiven + missed.length

  // Symptoms: how many days each, and which days
  const symptoms = new Map<string, string[]>()
  for (const log of logs) {
    for (const s of log.symptoms) symptoms.set(s, [...(symptoms.get(s) ?? []), log.log_date])
  }

  // Appetite: how many days at each level
  const appetite = new Map<string, number>()
  for (const log of logs) {
    if (log.appetite) appetite.set(log.appetite, (appetite.get(log.appetite) ?? 0) + 1)
  }

  // Expenses by category
  const byCategory = new Map<string, number[]>()
  for (const e of expenses) {
    const name = e.expense_categories?.name ?? 'No category'
    byCategory.set(name, [...(byCategory.get(name) ?? []), e.amount])
  }

  return {
    medications,
    doses: { due: dosesDue, given: dosesGiven, missed, unrecordedDays: doseDays.length - recordedDays.length },
    weights: logs.filter((l) => l.weight_kg !== null).map((l) => ({ date: l.log_date, kg: l.weight_kg! })),
    symptoms: [...symptoms].sort((a, b) => b[1].length - a[1].length),
    appetite,
    // Days with anything written, newest first
    days: logs
      .filter((l) => l.symptoms.length || l.appetite || l.weight_kg !== null || l.notes || l.extra_medications || l.photo_paths.length)
      .reverse(),
    events,
    expenses: {
      total: sumAmounts(expenses),
      byCategory: [...byCategory]
        .map(([name, amounts]) => ({ name, total: sumAmounts(amounts.map((amount) => ({ amount }))) }))
        .sort((a, b) => b.total - a.total),
    },
  }
}

async function loadActiveMedications(petId: string): Promise<MedicationWithSchedules[]> {
  const { data, error } = await supabase
    .from('medications')
    .select('*, medication_schedules(*)')
    .eq('pet_id', petId)
    .eq('active', true)
    .order('name')
    .order('time_of_day', { referencedTable: 'medication_schedules' })
  if (error) throw error
  return data
}

async function loadLogsBetween(petId: string, from: string, to: string): Promise<DailyLog[]> {
  const { data, error } = await supabase
    .from('daily_logs')
    .select('*')
    .eq('pet_id', petId)
    .gte('log_date', from)
    .lte('log_date', to)
    .order('log_date')
  if (error) throw error
  return data
}
