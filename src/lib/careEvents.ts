import type { Tables, TablesInsert, TablesUpdate } from './database.types'
import { todayISO } from './dates'
import { supabase } from './supabase'

export type EventFile = Tables<'care_event_files'>
// Each event comes with its attached files (prescription, exam results…)
export type CareEvent = Tables<'care_events'> & { care_event_files: EventFile[] }

const WITH_FILES = '*, care_event_files(*)'

export const EVENT_KINDS = ['vet', 'exam', 'vaccine', 'deworming', 'grooming', 'other'] as const
export type EventKind = (typeof EVENT_KINDS)[number]

export const KIND_LABELS: Record<EventKind, string> = {
  vet: 'Vet visit',
  exam: 'Exam',
  vaccine: 'Vaccine',
  deworming: 'Deworming',
  grooming: 'Grooming',
  other: 'Other',
}

export const KIND_EMOJI: Record<EventKind, string> = {
  vet: '🩺',
  exam: '🧪',
  vaccine: '💉',
  deworming: '🪱',
  grooming: '✂️',
  other: '📅',
}

// Upcoming (today on, soonest first) and past (newest first)
export async function loadCareEvents(petId: string) {
  const today = todayISO()
  const [upcoming, past] = await Promise.all([
    supabase.from('care_events').select(WITH_FILES).eq('pet_id', petId).gte('event_date', today)
      .order('event_date').order('event_time', { nullsFirst: true }),
    supabase.from('care_events').select(WITH_FILES).eq('pet_id', petId).lt('event_date', today)
      .order('event_date', { ascending: false }).limit(100),
  ])
  if (upcoming.error) throw upcoming.error
  if (past.error) throw past.error
  return { upcoming: upcoming.data, past: past.data }
}

// The next events within `days` days (for the Today page)
export async function loadNextEvents(petId: string, until: string): Promise<CareEvent[]> {
  const { data, error } = await supabase
    .from('care_events')
    .select(WITH_FILES)
    .eq('pet_id', petId)
    .gte('event_date', todayISO())
    .lte('event_date', until)
    .order('event_date')
    .order('event_time', { nullsFirst: true })
  if (error) throw error
  return data
}

// Returns the new events' ids, in the same order
export async function createCareEvents(events: TablesInsert<'care_events'>[]) {
  const { data, error } = await supabase.from('care_events').insert(events).select('id')
  if (error) throw error
  return data.map((e) => e.id)
}

export async function updateCareEvent(id: string, fields: TablesUpdate<'care_events'>) {
  // A new date or time means the "tomorrow" reminder should go out again
  const { error } = await supabase.from('care_events').update({ ...fields, reminded_at: null }).eq('id', id)
  if (error) throw error
}

export async function deleteCareEvent(id: string) {
  const { error } = await supabase.from('care_events').delete().eq('id', id)
  if (error) throw error
}

// 'Tue, Dec 23 · 14:30'
export function formatEventWhen(event: Pick<CareEvent, 'event_date' | 'event_time'>, formatDate: (iso: string) => string) {
  return event.event_time ? `${formatDate(event.event_date)} · ${event.event_time.slice(0, 5)}` : formatDate(event.event_date)
}

// Events between two dates, oldest first (for the vet report)
export async function loadCareEventsBetween(petId: string, from: string, to: string): Promise<CareEvent[]> {
  const { data, error } = await supabase
    .from('care_events')
    .select(WITH_FILES)
    .eq('pet_id', petId)
    .gte('event_date', from)
    .lte('event_date', to)
    .order('event_date')
  if (error) throw error
  return data
}
