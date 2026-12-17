import { supabase } from './supabase'

// Turning dose reminders on and off on this device (Web Push).
// The browser gives each device a "subscription" (an address at Apple's or
// Google's push service plus keys); we store it so the server can reach it.

const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const SW_URL = '/sw.js'

export type PushState =
  | 'unsupported' // this browser can't receive notifications
  | 'install' // iPhone/iPad: only works after "Add to Home Screen"
  | 'blocked' // the person said no; only the phone's settings can undo it
  | 'off'
  | 'on'

export async function getPushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    return isIOS ? 'install' : 'unsupported'
  }
  if (!VAPID_PUBLIC_KEY) return 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const registration = await navigator.serviceWorker.getRegistration(SW_URL)
  const subscription = await registration?.pushManager.getSubscription()
  return subscription ? 'on' : 'off'
}

// The public key comes as base64-url text; the browser wants the raw bytes
function keyBytes(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0))
}

// Must run from a tap: browsers only show the permission prompt in response to one
export async function turnOnReminders(): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'

  const registration = await navigator.serviceWorker.register(SW_URL)
  await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(VAPID_PUBLIC_KEY!),
  })
  const { keys } = subscription.toJSON()

  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: subscription.endpoint, p256dh: keys!.p256dh!, auth: keys!.auth! },
    { onConflict: 'endpoint' },
  )
  if (error) {
    await subscription.unsubscribe() // don't leave the device subscribed with nothing saved
    throw error
  }
  return 'on'
}

export async function turnOffReminders(): Promise<PushState> {
  const registration = await navigator.serviceWorker.getRegistration(SW_URL)
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    await subscription.unsubscribe()
  }
  return 'off'
}

// Asks the server to send a sample reminder to this person's devices; returns how many got it
export async function sendTestReminder(): Promise<number> {
  const { data } = await supabase.auth.getSession()
  const response = await fetch('/api/test-reminder', {
    method: 'POST',
    headers: { authorization: `Bearer ${data.session?.access_token ?? ''}` },
  })
  if (!response.ok) throw new Error(`Test failed (${response.status})`)
  const body = (await response.json()) as { sent: number }
  return body.sent
}
