-- Dlaždice zakázek a produktů jsou na Přehledu bez ikony, dokud ji někdo nenastaví.
-- Smaže jen emoji ikony u zakázek a produktů; nahrané obrázky a ikony oborů zůstávají.
-- Nová zakázka i produkt už se zakládají bez ikony. Spusťte jednou.

update pages
   set icon = ''
 where kind in ('job', 'product')
   and coalesce(icon, '') <> ''
   and icon not like 'data:image/%'
   and icon not like 'http%';
