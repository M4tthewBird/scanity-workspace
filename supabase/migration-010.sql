-- Barvy dlaždic a udržování projektu naživu. Spusťte jednou po migration-009.sql.
-- Jen přidává, stávající data nemění.

-- Barva pozadí dlaždice na Přehledu (blue, green, yellow, orange, red, purple, gray; null = bez barvy).
alter table pages add column color text;

-- Free tier Supabase projekt po týdnu bez aktivity uspí. GitHub Actions (.github/workflows/keepalive.yml)
-- proto každé 3 dny zavolá keepalive(), která přepíše jediný řádek s časem posledního pingu.
create table keepalive (
  id int primary key default 1 check (id = 1),
  pinged_at timestamptz not null default now(),
  pings bigint not null default 0
);
insert into keepalive (id) values (1);

-- Bez politik: přes API jde tabulka jen číst a měnit funkcí níže, nic jiného z ní nevyleze.
alter table keepalive enable row level security;

create function keepalive() returns timestamptz
language sql security definer set search_path = public as
$$ update keepalive set pinged_at = now(), pings = pings + 1 where id = 1 returning pinged_at $$;

revoke all on function keepalive() from public;
grant execute on function keepalive() to anon, authenticated;
