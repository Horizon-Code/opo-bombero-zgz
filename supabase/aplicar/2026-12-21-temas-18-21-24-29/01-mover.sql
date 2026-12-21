-- Mismo criterio que 2026-12-21-temas-14-17-19: cada bloque, en el tema al que la bibliografía oficial
-- asigna su manual. Los dos son del IVASPE:
--   · Tema 11, apdo. 10 «Herramienta eléctrica de rotura» (107 preguntas): del tema 21 al 24 (nodo 24.1)
--   · Tema 15, apdo. 5.6 «El alcance de las lanzas» (15): del tema 18 al 29 (nodo 29.14)
-- Los ids no cambian, así que el progreso se conserva. Copia previa en banco_respaldo_20261221_temas2.
-- Se puede repetir: la segunda vez no cambia nada.
create table if not exists public.banco_respaldo_20261221_temas2 as
  select * from public.banco_preguntas
   where (tema = 21 and bloque like 'C-herramienta\_electrica\_rotura\_ivaspe\_t11\_10-%')
      or (tema = 18 and bloque like 'C-alcance\_lanzas\_akron\_ivaspe\_t15\_5\_6-%');
alter table public.banco_respaldo_20261221_temas2 enable row level security;
revoke all on public.banco_respaldo_20261221_temas2 from anon, authenticated;

with m as (update public.banco_preguntas set tema = 24, nodo = '24.1', tambien_en = '{}', editada_at = now()
  where tema = 21 and bloque like 'C-herramienta\_electrica\_rotura\_ivaspe\_t11\_10-%' returning id)
select 'del 21 al 24: ' || count(*) from m;
with m as (update public.banco_preguntas set tema = 29, nodo = '29.14', tambien_en = '{}', editada_at = now()
  where tema = 18 and bloque like 'C-alcance\_lanzas\_akron\_ivaspe\_t15\_5\_6-%' returning id)
select 'del 18 al 29: ' || count(*) from m;

do $$
begin
  if (select count(*) from public.banco_respaldo_20261221_temas2) <> 122
     or (select count(*) from public.banco_preguntas where tema = 24 and nodo = '24.1' and bloque like 'C-herramienta\_electrica\_rotura\_ivaspe\_t11\_10-%') <> 107
     or (select count(*) from public.banco_preguntas where tema = 29 and nodo = '29.14' and bloque like 'C-alcance\_lanzas\_akron\_ivaspe\_t15\_5\_6-%') <> 15
  then raise exception 'Los recuentos no cuadran: no se aplica nada'; end if;
end $$;
