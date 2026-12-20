-- ============================================================
-- OPO BOMBERO ZGZ · MIGRACIÓN 14 · callejero nuevo (Anexo III de la rectificación del 1/12/2026)
-- · progreso_callejero.en_simulacros: en cuántos simulacros ha salido cada pregunta, para que no se
--   repitan entre simulacros hasta agotar las de su tipo. Las filas del callejero anterior (ids
--   «entrada:c012»…) se quedan como están: la app solo lee las del banco nuevo (ids «CJ-…»).
-- · callejero_retiradas(): ids de las preguntas del callejero con avisos abiertos (pendiente o en
--   revisión) de 2 o más usuarios distintos. La app no las saca hasta que se resuelven. Es
--   security definer porque cada usuario solo puede leer sus propios avisos (RLS de la migración 5);
--   devuelve solo los ids, nada de quién avisó ni qué dijo.
-- No borra nada; se puede repetir.
-- ============================================================

alter table public.progreso_callejero
  add column if not exists en_simulacros integer not null default 0;
alter table public.progreso_callejero drop constraint if exists progreso_callejero_en_simulacros_check;
alter table public.progreso_callejero add constraint progreso_callejero_en_simulacros_check
  check (en_simulacros >= 0 and en_simulacros <= 100000);

create or replace function public.callejero_retiradas()
returns setof text
language sql stable security definer set search_path = public as $$
  select substr(r.pregunta_id, length('callejero:') + 1)
    from public.reportes_preguntas r
   where r.pregunta_id like 'callejero:%'
     and r.estado in ('pendiente', 'revisada')
   group by r.pregunta_id
  having count(distinct r.user_id) >= 2
$$;
revoke all on function public.callejero_retiradas() from public, anon;
grant execute on function public.callejero_retiradas() to authenticated;

select 'callejero nuevo: columna en_simulacros ' ||
  case when exists (select 1 from information_schema.columns where table_schema = 'public'
                     and table_name = 'progreso_callejero' and column_name = 'en_simulacros') then 'lista' else 'FALTA' end ||
  ', ' || (select count(*) from public.callejero_retiradas()) || ' pregunta(s) retirada(s) ahora' as resultado;
