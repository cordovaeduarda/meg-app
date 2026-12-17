-- Appetite and weight in the daily log.
-- Both optional: a day can be logged without them.

alter table public.daily_logs
  -- How much she ate that day, on a fixed scale so days can be compared
  add column appetite  text check (appetite in ('none', 'low', 'normal', 'high')),
  -- Weight in kg on days she was weighed (e.g. 8.45)
  add column weight_kg numeric(5, 2) check (weight_kg > 0);

-- Speeds up "last weights" for the weight chart
create index on public.daily_logs (pet_id, log_date) where weight_kg is not null;
