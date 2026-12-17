-- The reminders job (api/dose-reminders.ts and api/test-reminder.ts) runs on
-- the server with the service_role key. Tables here only grant access to
-- logged-in users, so give the server role exactly what the job needs.
grant select on public.pets, public.pet_members, public.medications,
               public.medication_schedules, public.dose_logs
  to service_role;

-- Reads devices to send to, and deletes ones that expired
grant select, delete on public.push_subscriptions to service_role;

-- Records which reminders were sent (so none goes out twice)
grant select, insert on public.dose_reminders_sent to service_role;
