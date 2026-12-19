-- BrainTab schema v1 (all rounds). Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create type idea_status     as enum ('spark','exploring','active','realized','parked','dropped');
create type goal_status     as enum ('active','paused','done','dropped');
create type progress_mode   as enum ('tasks','target','manual');
create type task_kind       as enum ('one_off','routine');
create type task_status     as enum ('open','done','dropped');
create type effort_size     as enum ('S','M','L');
create type track_type      as enum ('habit','skill','hobby');
create type cycle_type      as enum ('every_n_days','weekdays','times_per_week','every_n_weeks','monthly');
create type instance_status as enum ('pending','done','missed','frozen');
create table profiles (
  id                uuid primary key references auth.users on delete cascade,
  xp                int      not null default 0,
  daily_streak      int      not null default 0,
  best_daily_streak int      not null default 0,
  freezes           smallint not null default 0 check (freezes between 0 and 2),
  auto_carry        boolean  not null default false,
  day_start_hour    smallint not null default 4 check (day_start_hour between 0 and 23),
  week_start        smallint not null default 6 check (week_start between 0 and 6),
  last_open_date    date
);
create table ideas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  title       text not null,
  notes       text,
  status      idea_status not null default 'spark',
  created_at  timestamptz not null default now(),
  realized_at timestamptz
);
create table goals (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  parent_id     uuid references goals on delete cascade check (parent_id <> id),
  title         text not null,
  why           text,
  deadline      date,
  status        goal_status   not null default 'active',
  progress_mode progress_mode not null default 'tasks',
  target_count  int      check (target_count > 0),
  manual_pct    smallint check (manual_pct between 0 and 100),
  created_at    timestamptz not null default now(),
  done_at       timestamptz
);
create table tracks (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  type           track_type not null,
  name           text not null,
  xp             int not null default 0,
  current_streak int not null default 0,
  best_streak    int not null default 0,
  created_at     timestamptz not null default now()
);
create table tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  title         text not null,
  notes         text,
  kind          task_kind   not null default 'one_off',
  effort        effort_size not null default 'S',
  do_date       date,
  deadline      date,
  is_continuing boolean not null default false,
  carry_count   int     not null default 0,
  status        task_status not null default 'open',
  track_id      uuid references tracks on delete set null,
  created_at    timestamptz not null default now(),
  completed_at  timestamptz
);
create index tasks_user_status_do on tasks (user_id, status, do_date);
create table routines (
  task_id        uuid primary key references tasks on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users on delete cascade,
  cycle          cycle_type not null,
  every_n        smallint check (every_n > 0),
  weekdays       smallint[],
  times_per_week smallint check (times_per_week between 1 and 7),
  month_day      smallint check (month_day between 1 and 31),
  start_date     date not null default current_date,
  end_date       date
);
create table task_instances (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  task_id      uuid not null references tasks on delete cascade,
  due_date     date not null,
  status       instance_status not null default 'pending',
  completed_at timestamptz,
  minutes      int check (minutes >= 0),
  unique (task_id, due_date)
);
create table idea_goals (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  idea_id uuid not null references ideas on delete cascade,
  goal_id uuid not null references goals on delete cascade,
  primary key (idea_id, goal_id)
);
create table task_goals (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  task_id uuid not null references tasks on delete cascade,
  goal_id uuid not null references goals on delete cascade,
  primary key (task_id, goal_id)
);
create table goal_tracks (
  user_id  uuid not null default auth.uid() references auth.users on delete cascade,
  goal_id  uuid not null references goals  on delete cascade,
  track_id uuid not null references tracks on delete cascade,
  primary key (goal_id, track_id)
);
create table xp_events (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  amount     int  not null,
  reason     text not null,
  source_id  uuid,
  track_id   uuid references tracks on delete set null,
  created_at timestamptz not null default now()
);
create table user_achievements (
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  code        text not null,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, code)
);
create function goals_two_levels() returns trigger language plpgsql as $$
begin
  if new.parent_id is not null then
    if exists (select 1 from goals where id = new.parent_id and parent_id is not null) then
      raise exception 'A sub-goal cannot have its own sub-goals';
    end if;
    if exists (select 1 from goals where parent_id = new.id) then
      raise exception 'A goal with sub-goals cannot become a sub-goal';
    end if;
  end if;
  return new;
end $$;
create trigger goals_two_levels before insert or update of parent_id on goals
  for each row execute function goals_two_levels();
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
do $$
declare t text;
begin
  foreach t in array array['ideas','goals','tracks','tasks','routines','task_instances',
                           'idea_goals','task_goals','goal_tracks','xp_events','user_achievements']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own_rows on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
alter table profiles enable row level security;
create policy own_profile on profiles for all using (id = auth.uid()) with check (id = auth.uid());
