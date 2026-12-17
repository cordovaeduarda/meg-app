-- Refill alerts, vet visits & vaccines, and photos.

-- ── Refill alerts ───────────────────────────────────────────────────
-- How many units (pills, ml…) are left, and how many each dose uses.
-- stock_left null = not tracking this medication.
alter table public.medications
  add column stock_left        numeric(8, 2) check (stock_left >= 0),
  add column units_per_dose    numeric(6, 2) not null default 1 check (units_per_dose > 0),
  -- When the "running low" notification went out; cleared on refill
  add column refill_alerted_at timestamptz;

-- Ticking a dose uses its units; unticking (same day) puts them back.
-- Done in the database so it's right whoever ticks, from any device.
create function private.track_stock()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    update public.medications m
       set stock_left = greatest(m.stock_left - m.units_per_dose, 0)
      from public.medication_schedules s
     where s.id = new.schedule_id and m.id = s.medication_id and m.stock_left is not null;
    return new;
  end if;

  -- Only an untick today gives units back; old logs removed along with a
  -- deleted schedule time were really given, so they stay used
  if old.log_date = (now() at time zone 'America/Sao_Paulo')::date then
    update public.medications m
       set stock_left = m.stock_left + m.units_per_dose
      from public.medication_schedules s
     where s.id = old.schedule_id and m.id = s.medication_id and m.stock_left is not null;
  end if;
  return old;
end;
$$;

create trigger dose_logs_track_stock
  after insert or delete on public.dose_logs
  for each row execute function private.track_stock();

-- Refilling (stock goes up) re-arms the "running low" notification
create function private.reset_refill_alert()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.stock_left is distinct from old.stock_left
     and (old.stock_left is null or new.stock_left > old.stock_left) then
    new.refill_alerted_at := null;
  end if;
  return new;
end;
$$;

create trigger medications_reset_refill_alert
  before update on public.medications
  for each row execute function private.reset_refill_alert();

-- ── Vet visits, vaccines, deworming… ────────────────────────────────
create table public.care_events (
  id           uuid primary key default gen_random_uuid(),
  pet_id       uuid not null references public.pets (id) on delete cascade,
  kind         text not null check (kind in ('vet', 'vaccine', 'deworming', 'grooming', 'other')),
  title        text not null,                 -- 'Cardiologist check-up', 'V10'
  event_date   date not null,
  event_time   time,                          -- optional
  notes        text,
  reminded_at  timestamptz,                   -- when the "tomorrow" reminder went out
  created_at   timestamptz not null default now()
);

create index on public.care_events (pet_id, event_date);

alter table public.care_events enable row level security;
grant select, insert, update, delete on public.care_events to authenticated;

create policy "Members manage care events" on public.care_events
  for all to authenticated
  using (private.is_pet_member(pet_id)) with check (private.is_pet_member(pet_id));

-- ── Photos ──────────────────────────────────────────────────────────
-- Paths of photos in the "photos" bucket (receipts already have expenses.receipt_path)
alter table public.daily_logs
  add column photo_paths text[] not null default '{}';

-- Private bucket; every file lives under '<pet_id>/…' so access follows pet membership
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Members read their pet's photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and private.is_pet_member(((storage.foldername(name))[1])::uuid));

create policy "Members upload their pet's photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and private.is_pet_member(((storage.foldername(name))[1])::uuid));

create policy "Members delete their pet's photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and private.is_pet_member(((storage.foldername(name))[1])::uuid));

-- ── What the reminders job needs ────────────────────────────────────
grant select on public.care_events to service_role;
grant update (reminded_at) on public.care_events to service_role;
grant update (refill_alerted_at) on public.medications to service_role;
