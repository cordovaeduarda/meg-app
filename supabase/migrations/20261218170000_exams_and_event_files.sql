-- Exams as a kind of care event, and files (prescriptions, exam results…) attached to events

alter table public.care_events drop constraint care_events_kind_check;
alter table public.care_events add constraint care_events_kind_check
  check (kind in ('vet', 'exam', 'vaccine', 'deworming', 'grooming', 'other'));

-- ── Files attached to an event ──────────────────────────────────────
-- The file itself lives in the "documents" bucket at '<pet_id>/events/<random>.<ext>';
-- this row keeps its original name so it reads "Hemograma.pdf", not a random id.
create table public.care_event_files (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.care_events (id) on delete cascade,
  pet_id        uuid not null references public.pets (id) on delete cascade,
  path          text not null unique,
  name          text not null,
  content_type  text not null,
  size_bytes    integer not null,
  created_at    timestamptz not null default now()
);

create index on public.care_event_files (event_id);

alter table public.care_event_files enable row level security;
grant select, insert, delete on public.care_event_files to authenticated;

create policy "Members manage event files" on public.care_event_files
  for all to authenticated
  using (private.is_pet_member(pet_id)) with check (private.is_pet_member(pet_id));

-- ── Private bucket for documents: PDFs and photos of paper ──────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520,
        array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

create policy "Members read their pet's documents" on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and private.is_pet_member(((storage.foldername(name))[1])::uuid));

create policy "Members upload their pet's documents" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and private.is_pet_member(((storage.foldername(name))[1])::uuid));

create policy "Members delete their pet's documents" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and private.is_pet_member(((storage.foldername(name))[1])::uuid));
