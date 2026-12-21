-- Phone reminders for tasks with a start time (Web Push).
create table if not exists push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  lead_min   smallint not null default 10 check (lead_min between 0 and 1440),
  tz         text not null default 'Asia/Dhaka',
  created_at timestamptz not null default now()
);
-- Which reminders were already sent, so nothing is sent twice. Only the server touches this table.
create table if not exists reminder_log (
  task_id    uuid not null references tasks on delete cascade,
  sub_id     uuid not null references push_subscriptions on delete cascade,
  do_date    date not null,
  start_time time not null,
  sent_at    timestamptz not null default now(),
  primary key (task_id, sub_id, do_date, start_time)
);
alter table push_subscriptions enable row level security;
alter table reminder_log enable row level security;
drop policy if exists own_rows on push_subscriptions;
create policy own_rows on push_subscriptions for all using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on push_subscriptions to authenticated;
