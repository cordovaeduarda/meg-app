-- Dose reminders (Web Push).
--
-- Each phone/browser that turns reminders on creates a "subscription": an
-- address at Apple's/Google's push service plus keys. The scheduled function
-- (api/dose-reminders.ts) sends a reminder there when a dose is due.

-- ── One row per device with reminders on ────────────────────────────
create table public.push_subscriptions (
  endpoint    text primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

create index on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

-- People manage only their own devices
create policy "Users manage their own push subscriptions" on public.push_subscriptions
  for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ── Which reminders were already sent ───────────────────────────────
-- The scheduler can run twice for the same slot; the primary key makes sure
-- a dose is reminded at most once per day. Only the server touches this
-- table (no grants, no policies for app users).
create table public.dose_reminders_sent (
  schedule_id  uuid not null references public.medication_schedules (id) on delete cascade,
  log_date     date not null,
  sent_at      timestamptz not null default now(),
  primary key (schedule_id, log_date)
);

alter table public.dose_reminders_sent enable row level security;
