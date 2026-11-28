-- ============================================================
-- OPO BOMBERO ZGZ · MIGRACIÓN 11 · el juego: liebre, cisterna y focos
-- Cuatro tablas nuevas para el Panel (diseño: claude/gamificacion-diseno.md):
-- · juego_perfil: fecha objetivo y horas por semana que el alumno dice en el alta,
--   y el avance que tenía ese día (de ahí sale la liebre).
-- · estudio_sesiones: cada rato de estudio apuntado (con cronómetro o a mano).
-- · juego_temas: lo que se guarda de cada tema (casillas de lectura y esquema, cuándo
--   se controló y los repasos superados).
-- · juego_semanas: una fila por semana con los litros, el tamaño de la cisterna, los
--   entrenos y el resultado al cerrarla (de ahí sale la racha).
-- RLS: cada usuario solo ve y toca lo suyo. No toca tablas ni políticas existentes.
-- Ejecutar en Supabase > SQL Editor. No borra nada; se puede repetir.
-- ============================================================

create table if not exists public.juego_perfil (
  user_id uuid primary key references auth.users(id) on delete cascade,
  fecha_inicio date not null default current_date,
  fecha_objetivo date not null,
  horas_semana numeric not null check (horas_semana between 1 and 80),
  avance_inicial numeric not null default 0 check (avance_inicial between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fecha_objetivo > fecha_inicio)
);

create table if not exists public.estudio_sesiones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  fecha date not null default current_date,
  tema smallint check (tema between 1 and 40),
  tipo text not null default 'lectura' check (tipo in ('lectura', 'esquema', 'tarjetas', 'otro')),
  minutos integer not null check (minutos between 1 and 600),
  origen text not null default 'mano' check (origen in ('crono', 'mano')),
  created_at timestamptz not null default now()
);
create index if not exists estudio_sesiones_user_fecha on public.estudio_sesiones (user_id, fecha);

create table if not exists public.juego_temas (
  user_id uuid not null references auth.users(id) on delete cascade,
  tema smallint not null check (tema between 1 and 40),
  lectura boolean not null default false,
  esquema boolean not null default false,
  estudiado_el date,
  controlado_el date,
  extinguido_el date,
  repasos smallint not null default 0 check (repasos >= 0),
  ultimo_repaso date,
  ultimo_pct smallint check (ultimo_pct between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, tema)
);

create table if not exists public.juego_semanas (
  user_id uuid not null references auth.users(id) on delete cascade,
  semana date not null,                       -- el lunes
  litros integer not null default 0 check (litros >= 0),
  tanque integer not null check (tanque > 0),
  cuerpo_hechas smallint not null default 0,
  cuerpo_plan smallint not null default 0,
  avance numeric check (avance between 0 and 1),
  resultado text check (resultado in ('cumplida', 'corta', 'perdida')),  -- null = semana en curso
  updated_at timestamptz not null default now(),
  primary key (user_id, semana)
);

alter table public.juego_perfil enable row level security;
alter table public.estudio_sesiones enable row level security;
alter table public.juego_temas enable row level security;
alter table public.juego_semanas enable row level security;

drop policy if exists "own juego_perfil" on public.juego_perfil;
create policy "own juego_perfil" on public.juego_perfil
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own estudio_sesiones" on public.estudio_sesiones;
create policy "own estudio_sesiones" on public.estudio_sesiones
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own juego_temas" on public.juego_temas;
create policy "own juego_temas" on public.juego_temas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own juego_semanas" on public.juego_semanas;
create policy "own juego_semanas" on public.juego_semanas
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

select 'migración 11 aplicada: juego_perfil, estudio_sesiones, juego_temas y juego_semanas' as resultado;
