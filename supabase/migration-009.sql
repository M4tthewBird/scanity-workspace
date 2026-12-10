-- Cenotvorba zakázky: položky s cenou (i rozpětím), typem ceny a stavem schválení.
-- Spusťte jednou po migration-008.sql. Jen přidává, stávající data nemění.

create table price_items (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages on delete cascade,
  title text not null default '',
  amount numeric,
  amount_to numeric,
  unit text not null default '' check (unit in ('', 'hour', 'month')),
  status text not null default 'draft' check (status in ('draft', 'sent', 'approved', 'rejected')),
  notes text not null default '',
  position double precision not null default 0,
  created_by uuid references members(user_id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index price_items_page on price_items (page_id);

alter table price_items enable row level security;
create policy "price_items all" on price_items for all using (is_member()) with check (is_member());
create trigger t_price_items before update on price_items for each row execute function touch();

alter publication supabase_realtime add table price_items;
