-- Poznámky: témata jako karty (např. „Realitní trh“, „Autobazary“) a v nich rychlé poznámky po řádcích.
-- Spusťte jednou po migration-007.sql. Jen přidává, stávající data nemění.

create table topics (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  position double precision not null default 0,
  created_by uuid references members(user_id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table notes (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid not null references topics on delete cascade,
  body text not null default '',
  position double precision not null default 0,
  created_by uuid references members(user_id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create index notes_topic on notes (topic_id);

alter table topics enable row level security;
alter table notes  enable row level security;

create policy "topics all" on topics for all using (is_member()) with check (is_member());
create policy "notes all"  on notes  for all using (is_member()) with check (is_member());

create trigger t_topics before update on topics for each row execute function touch();
create trigger t_notes  before update on notes  for each row execute function touch();

alter publication supabase_realtime add table topics, notes;

-- Nápady z karty Vývoj se přesouvají sem: zkopírují se do tématu „Nápady“ (u nápadu k produktu
-- s jeho názvem na začátku). Tabulka ideas zůstává beze změny, nic se nemaže.
with topic as (
  insert into topics (title, position)
  select 'Nápady', 0 where exists (select 1 from ideas where text <> '')
  returning id
)
insert into notes (topic_id, body, position, created_by, created_at)
select topic.id,
       coalesce(p.title || ': ', '') || i.text
         || case when coalesce(i.notes, '') <> '' then ' – ' || i.notes else '' end
         || case i.status when 'done' then ' (hotovo)' when 'rejected' then ' (zamítnuto)' else '' end,
       row_number() over (order by i.created_at),
       i.created_by, i.created_at
from ideas i
cross join topic
left join pages p on p.id = i.product_id
where i.text <> '';
