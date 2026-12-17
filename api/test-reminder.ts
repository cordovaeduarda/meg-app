import { adminClient, sendToUsers } from './_lib/push.js'

/**
 * POST /api/test-reminder: the "Send test" button in Settings.
 * Sends a sample reminder to the devices of whoever is logged in.
 * The app sends its login token, which is checked here before sending anything.
 */
export async function POST(request: Request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer /, '')
  if (!token) return Response.json({ error: 'Not logged in' }, { status: 401 })

  const { data, error } = await adminClient().auth.getUser(token)
  if (error || !data.user) return Response.json({ error: 'Not logged in' }, { status: 401 })

  const sent = await sendToUsers([data.user.id], {
    title: '💊 Test reminder',
    body: "This is how dose reminders will look. You're all set!",
    url: '/settings',
    tag: 'test',
  })
  return Response.json({ sent })
}
