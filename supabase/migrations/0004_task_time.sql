-- Hourly planning: a task can have a start time and a length on its do date.
alter table tasks add column if not exists start_time time;
alter table tasks add column if not exists duration_min smallint check (duration_min between 5 and 1440);
