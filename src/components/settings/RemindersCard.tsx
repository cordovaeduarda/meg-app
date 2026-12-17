import { useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { errorMessage } from '@/lib/errors'
import { usePet } from '@/lib/pet-context'
import {
  getPushState,
  sendTestReminder,
  turnOffReminders,
  turnOnReminders,
  type PushState,
} from '@/lib/push'

const HINTS: Partial<Record<PushState, string>> = {
  install:
    'On iPhone, reminders only work from the home screen: in Safari tap Share → Add to Home Screen, then open Meg from there.',
  unsupported: "This browser can't receive reminders. Try Chrome on Android or the home-screen app on iPhone.",
  blocked: 'Notifications are blocked for this app. Allow them in the phone or browser settings, then come back.',
}

// Dose reminders on this device: on/off and a test button
function RemindersCard() {
  const pet = usePet()
  // null = still checking this device
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    getPushState()
      .then(setState)
      .catch(() => setState('unsupported'))
  }, [])

  async function run(action: () => Promise<PushState | void>) {
    setBusy(true)
    setMessage(null)
    try {
      const next = await action()
      if (next) setState(next)
    } catch (err) {
      setMessage(errorMessage(err, 'Something went wrong. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function test() {
    const sent = await sendTestReminder()
    setMessage(
      sent > 0
        ? "Sent! If it doesn't show up in a few seconds, check that notifications are allowed for this app."
        : "Couldn't reach this device. Turn reminders off and on again.",
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          {state === 'on' ? <Bell className="size-4" /> : <BellOff className="size-4" />} Dose reminders
        </CardTitle>
        <CardDescription>
          {state === 'on'
            ? `On for this device. You'll get a notification when one of ${pet.name}'s doses is due and hasn't been ticked yet.`
            : `Get a notification on this device when one of ${pet.name}'s doses is due.`}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {state === null ? (
          <p className="text-sm text-muted-foreground">Checking this device…</p>
        ) : state === 'on' ? (
          <div className="flex gap-2">
            <Button variant="outline" disabled={busy} onClick={() => void run(test)}>
              Send test
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => void run(turnOffReminders)}>
              Turn off
            </Button>
          </div>
        ) : state === 'off' ? (
          <Button className="self-start" disabled={busy} onClick={() => void run(turnOnReminders)}>
            <Bell /> {busy ? 'Turning on…' : 'Turn on reminders'}
          </Button>
        ) : null}

        {(message ?? (state && HINTS[state])) && (
          <p className="text-sm text-muted-foreground">{message ?? (state && HINTS[state])}</p>
        )}
        {state === 'on' && (
          <p className="text-xs text-muted-foreground">
            Reminders can arrive up to about 20 minutes after the dose time. Each person who shares{' '}
            {pet.name} turns them on on their own phone.
          </p>
        )}
      </CardContent>
    </Card>
  )
}

export default RemindersCard
