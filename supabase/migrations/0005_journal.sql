-- Journal tab: daily log entries, saved items (links / screenshots / documents) and their files.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists journal_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  entry_date date not null,
  body       text not null,
  created_at timestamptz not null default now()
);
create table if not exists saved_items (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  title      text not null,
  url        text,
  note       text,
  price      numeric(12,2),
  bought     boolean not null default false,
  bought_at  timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists saved_files (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users on delete cascade,
  saved_id   uuid not null references saved_items on delete cascade,
  path       text not null,
  name       text not null,
  mime       text,
  size       int,
  created_at timestamptz not null default now()
);
create index if not exists journal_entries_user_date on journal_entries (user_id, entry_date desc);
create index if not exists saved_files_item on saved_files (saved_id);

do $$
declare t text;
begin
  foreach t in array array['journal_entries','saved_items','saved_files'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists own_rows on %I', t);
    execute format('create policy own_rows on %I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
grant select, insert, update, delete on journal_entries, saved_items, saved_files to authenticated;

-- Private file storage, 10 MB per file; each user can only touch their own folder.
insert into storage.buckets (id, name, public, file_size_limit)
values ('journal-files', 'journal-files', false, 10485760)
on conflict (id) do update set file_size_limit = excluded.file_size_limit, public = false;

drop policy if exists journal_files_own on storage.objects;
create policy journal_files_own on storage.objects for all to authenticated
  using (bucket_id = 'journal-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'journal-files' and (storage.foldername(name))[1] = auth.uid()::text);
