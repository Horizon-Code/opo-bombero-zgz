-- Cada bloque, en el tema al que la bibliografía oficial de la Escuela asigna su manual:
--   · IVASPE, apdo. 6.3 «Agentes extintores» (108 preguntas): del tema 17 al 14 (nodo 14.7)
--   · Arkaute, libro 4.1, cap. 2 «Productos de la combustión» (136): del tema 14 al 19 (nodo 19.1)
-- Solo cambian tema, nodo y tambien_en. Los ids no cambian, así que el progreso de los alumnos se conserva.
-- Copia previa en banco_respaldo_20261221_temas. Se puede repetir: la segunda vez no cambia nada.
create table if not exists public.banco_respaldo_20261221_temas as
  select * from public.banco_preguntas
   where (tema = 17 and bloque like 'C-agentes\_extintores\_ivaspe\_t1\_6\_3-%')
      or (tema = 14 and bloque like 'C-productos\_combustion\_arkaute\_cap2-%');
alter table public.banco_respaldo_20261221_temas enable row level security;
revoke all on public.banco_respaldo_20261221_temas from anon, authenticated;

with m as (update public.banco_preguntas set tema = 14, nodo = '14.7', tambien_en = '{}', editada_at = now()
  where tema = 17 and bloque like 'C-agentes\_extintores\_ivaspe\_t1\_6\_3-%' returning id)
select 'del 17 al 14: ' || count(*) from m;
with m as (update public.banco_preguntas set tema = 19, nodo = '19.1', tambien_en = '{}', editada_at = now()
  where tema = 14 and bloque like 'C-productos\_combustion\_arkaute\_cap2-%' returning id)
select 'del 14 al 19: ' || count(*) from m;

do $$
begin
  if (select count(*) from public.banco_respaldo_20261221_temas) <> 244
     or (select count(*) from public.banco_preguntas where tema = 14 and nodo = '14.7' and bloque like 'C-agentes\_extintores\_ivaspe\_t1\_6\_3-%') <> 108
     or (select count(*) from public.banco_preguntas where tema = 19 and nodo = '19.1' and bloque like 'C-productos\_combustion\_arkaute\_cap2-%') <> 136
  then raise exception 'Los recuentos no cuadran: no se aplica nada'; end if;
end $$;
