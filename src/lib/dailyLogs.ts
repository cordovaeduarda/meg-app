import type { Tables } from './database.types'
import { supabase } from './supabase'

export type DailyLog = Tables<'daily_logs'>

export type DailyLogFields = { 
    symptoms: string[],
    extra_medications: string | null,
    notes: string | null,
    appetite: Appetite | null,
    weight_kg: number | null,
    photo_paths: string[]
}

// How much she ate, on a fixed scale (the database only accepts these)
export const APPETITES = ['none', 'low', 'normal', 'high'] as const
export type Appetite = (typeof APPETITES)[number]

// One day in the history overview
export type LogSummary = Pick<DailyLog, 'log_date' | 'symptoms' | 'appetite' | 'weight_kg' | 'notes' | 'extra_medications' | 'photo_paths'>

//given a pet id and a date, returns that day's log, or
//null if there isn't one
export async function loadDailyLog (petId: string, date: string): Promise<DailyLog | null> {
    const { data, error} = await supabase
        .from('daily_logs')
        .select('*')
        .eq('pet_id', petId)
        .eq('log_date', date)
        .maybeSingle() //"I expect zero or one row"

    if (error) throw error

    return data
}

//given a pet id, date and the three fields, creates or
//updates that day's row, and returns the row as saved
export async function saveDailyLog (petId: string, date: string, fields: DailyLogFields): Promise<DailyLog> {
    const { data, error } = await supabase
        .from('daily_logs')
        .upsert({
            pet_id: petId,
            log_date: date,
            ...fields,
            updated_at: new Date().toISOString()
        }, { onConflict: 'pet_id,log_date' })
        .select()
        .single()

    if (error) throw error

    return data
}

// Adds a line to a day's notes (the Quick note on the Today page),
// keeping what's already there: symptoms, extra medication and earlier notes
export async function appendNote (petId: string, date: string, text: string) {
    const log = await loadDailyLog(petId, date)
    const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
    const line = `${time} ${text.trim()}`

    await saveDailyLog(petId, date, {
        symptoms: log?.symptoms ?? [],
        extra_medications: log?.extra_medications ?? null,
        notes: log?.notes ? `${log.notes}\n${line}` : line,
        appetite: (log?.appetite as Appetite | null) ?? null,
        weight_kg: log?.weight_kg ?? null,
        photo_paths: log?.photo_paths ?? [],
    })
}

// Every logged day from `from` ('YYYY-MM-DD') to today, oldest first
export async function loadLogsSince (petId: string, from: string): Promise<LogSummary[]> {
    const { data, error } = await supabase
        .from('daily_logs')
        .select('log_date, symptoms, appetite, weight_kg, notes, extra_medications, photo_paths')
        .eq('pet_id', petId)
        .gte('log_date', from)
        .order('log_date')

    if (error) throw error

    return data
}

// A day whose fields were all cleared still has a row; this tells the two apart
export function hasContent(log: LogSummary) {
    return log.symptoms.length > 0 || !!log.appetite || log.weight_kg !== null || !!log.notes
        || !!log.extra_medications || log.photo_paths.length > 0
}

export const APPETITE_LABELS: Record<Appetite, string> = {
    none: "Didn't eat",
    low: 'Ate a little',
    normal: 'Ate normally',
    high: 'Ate a lot',
}
