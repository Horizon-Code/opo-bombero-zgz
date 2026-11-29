-- ============================================================
-- OPO BOMBERO ZGZ · MIGRACIÓN 12 · la ruta de cada alumno
-- Añade tres columnas a juego_perfil (migración 11):
-- · ruta_tipo: 'recomendada' (primero los temas cortos), 'oficial' (del 1 al 40) o 'propia'.
-- · ruta: el orden de los 40 temas, solo cuando ruta_tipo = 'propia'.
-- · medida: con qué vara se midió avance_inicial. 1 = por número de temas (la primera versión);
--   2 = por trabajo (preguntas). La app pone al día sola los perfiles que estén en 1.
-- No borra nada ni toca otras tablas; se puede repetir.
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

alter table public.juego_perfil
  add column if not exists ruta_tipo text not null default 'recomendada',
  add column if not exists ruta smallint[],
  add column if not exists medida smallint not null default 1;

alter table public.juego_perfil drop constraint if exists juego_perfil_ruta_tipo_check;
alter table public.juego_perfil add constraint juego_perfil_ruta_tipo_check
  check (ruta_tipo in ('recomendada', 'oficial', 'propia'));
alter table public.juego_perfil drop constraint if exists juego_perfil_ruta_check;
alter table public.juego_perfil add constraint juego_perfil_ruta_check
  check (ruta is null or array_length(ruta, 1) = 40);

select 'migración 12 aplicada: juego_perfil con ruta_tipo, ruta y medida' as resultado;
