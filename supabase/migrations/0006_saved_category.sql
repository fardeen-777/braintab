-- Categories for saved items.
alter table saved_items add column if not exists category text;
