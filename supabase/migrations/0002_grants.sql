-- New Supabase projects don't expose tables to the app automatically.
-- Give signed-in users table access; row-level security still limits them to their own rows.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
