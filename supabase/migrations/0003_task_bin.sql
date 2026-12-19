-- Bin for tasks: a deleted task keeps its row with a deleted_at time until it is restored or deleted forever.
alter table tasks add column if not exists deleted_at timestamptz;
