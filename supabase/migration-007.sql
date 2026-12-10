-- Vývoj rozdělený na Software a Hardware: u produktu sloupec track. Spusťte jednou po migration-006.sql.
-- Jen přidává sloupec, stávající data nemění. Produkty bez zařazení appka ukáže jako „Nezařazený vývoj“,
-- odkud jdou jedním výběrem přesunout.

alter table pages
  add column track text check (track in ('software','hardware'));
