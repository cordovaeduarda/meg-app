// Server-side helpers for the dose reminders. Files and folders starting with
// "_" inside api/ are not turned into functions by Vercel, so this is only shared code.
import { createClient } from '@supabase/supabase-js'
import { sendNotification, setVapidDetails, type WebPushError } from 'web-push'
import type { Database } from '../../src/lib/database.types.js'

// A client with the secret key: it skips the access rules, so it can read every
// pet's schedules and members. Only ever used inside these functions.
export function adminClient() {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (!url || !key) throw new Error('Missing VITE_SUPABASE_URL or SUPABASE_SECRET_KEY')
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export type Reminder = {
  title: string
  body: string
  url: string // page to open when the notification is tapped
  tag: string // same tag replaces the previous notification instead of stacking
}

let configured = false
function configure() {
  const publicKey = process.env.VITE_VAPID_PUBLIC_KEY
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) throw new Error('Missing VITE_VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY')
  if (!configured) {
    // The push services want a contact; the app's own address is enough
    setVapidDetails('https://meg-app-gules.vercel.app', publicKey, privateKey)
    configured = true
  }
}

// Sends one reminder to every device of these people. Returns how many devices got it.
export async function sendToUsers(userIds: string[], reminder: Reminder) {
  if (userIds.length === 0) return 0
  configure()
  const db = adminClient()
  const { data: subscriptions, error } = await db
    .from('push_subscriptions')
    .select('endpoint, p256dh, auth')
    .in('user_id', userIds)
  if (error) throw error

  const payload = JSON.stringify(reminder)
  const results = await Promise.all(
    subscriptions.map(async (s) => {
      try {
        await sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          payload,
          // A dose reminder is useless hours later: drop it if the phone is off for 2h
          { TTL: 60 * 60 * 2, urgency: 'high' },
        )
        return true
      } catch (err) {
        const status = (err as WebPushError).statusCode
        // 404/410: the device turned reminders off or the subscription expired
        if (status === 404 || status === 410) {
          await db.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
        } else {
          console.error('push failed:', status, (err as Error).message)
        }
        return false
      }
    }),
  )
  return results.filter(Boolean).length
}
