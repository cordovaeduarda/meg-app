import { handleSchedule } from '@vercel/schedules'
import { createClient } from '@supabase/supabase-js'

/**
 * Runs twice a week, called only by Vercel's scheduler (it has no public URL).
 * Makes one tiny query so Supabase's free plan doesn't pause the project
 * after 7 days without activity.
 */
export const POST = handleSchedule(async (meta) => {
  // The same variables the app is built with; functions can read them at runtime too
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('keepalive: missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')

  const supabase = createClient(url, key, { auth: { persistSession: false } })
  // Not logged in, so the access rules return zero rows, but the query still
  // reaches the database, and that counts as activity
  const { error } = await supabase.from('daily_logs').select('id', { head: true, count: 'exact' })
  if (error) throw new Error(`keepalive failed: ${error.message}`)

  console.log(`keepalive ok (${meta.executionId}, scheduled for ${meta.scheduledAt.toISOString()})`)
})
