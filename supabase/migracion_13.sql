-- ============================================================
-- OPO BOMBERO ZGZ · MIGRACIÓN 13 · el planificador
-- Diseño: claude/planificador-diseno.md (proyecto de Claude).
-- · juego_perfil: minutos de cada día de la semana, lectura previa y desde cuándo hay plan.
-- · juego_temas: intervalo del siguiente repaso y si el tema ha rebrotado.
-- · resultados: duración de cada test, para medir cuánto se tarda por pregunta.
-- · juego_dias (nueva): un día del alumno: minutos de ese día si cambian, el plan congelado
--   y los litros planificados.
-- RLS: cada usuario solo ve y toca lo suyo. No toca políticas existentes.
-- No borra nada; se puede repetir. Ejecutar en Supabase > SQL Editor.
-- ============================================================

alter table public.juego_perfil
  add column if not exists minutos_dia smallint[],
  add column if not exists lee_antes boolean not null default false,
  add column if not exists plan_desde date;
alter table public.juego_perfil drop constraint if exists juego_perfil_minutos_dia_check;
alter table public.juego_perfil add constraint juego_perfil_minutos_dia_check
  check (minutos_dia is null or array_length(minutos_dia, 1) = 7);

alter table public.juego_temas
  add column if not exists intervalo smallint,
  add column if not exists rebrote boolean not null default false;

alter table public.resultados
  add column if not exists segundos integer;

create table if not exists public.juego_dias (
  user_id uuid not null references auth.users(id) on delete cascade,
  fecha date not null,
  minutos smallint check (minutos is null or minutos between 0 and 960), -- null = los de su día de la semana; 0 = no puede
  tareas jsonb,                     -- plan de ese día, congelado la primera vez que se abre la app
  litros integer not null default 0,
  litros_plan integer,
  updated_at timestamptz not null default now(),
  primary key (user_id, fecha)
);

alter table public.juego_dias enable row level security;
drop policy if exists "own juego_dias" on public.juego_dias;
create policy "own juego_dias" on public.juego_dias
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

select 'migración 13 aplicada: minutos por día, intervalos de repaso, duración de los tests y juego_dias' as resultado;
