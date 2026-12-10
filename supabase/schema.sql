-- Sombra Orbital · esquema Supabase
-- Pegar entero en Supabase → SQL Editor → Run.

create table if not exists public.tanques (
  osm_id      bigint primary key,
  lat         double precision not null,
  lon         double precision not null,
  diametro_m  real not null,
  techo_flotante_candidato boolean not null default false,
  empresa     text not null default 'YPF · Refinería La Plata (Ensenada)'
);

create table if not exists public.mediciones (
  id            bigint generated always as identity primary key,
  creado        timestamptz not null default now(),
  tanque_osm_id bigint not null,
  release_id    int not null,          -- release de Esri Wayback
  captura       date,                  -- fecha real de la foto
  w_out         real,                  -- ancho sombra exterior (m)
  w_in          real,                  -- ancho sombra sobre el techo (m)
  f             real not null check (f >= 0 and f <= 1),
  barriles      int,
  fuente        text not null default 'manual' check (fuente in ('manual','auto'))
);

alter table public.tanques    enable row level security;
alter table public.mediciones enable row level security;

-- Lectura pública; inserción anónima solo de mediciones manuales. Nadie puede editar ni borrar.
drop policy if exists "leer tanques" on public.tanques;
create policy "leer tanques" on public.tanques for select using (true);
drop policy if exists "leer mediciones" on public.mediciones;
create policy "leer mediciones" on public.mediciones for select using (true);
drop policy if exists "medir" on public.mediciones;
create policy "medir" on public.mediciones for insert to anon, authenticated
  with check (fuente = 'manual' and f between 0 and 1 and w_out > 0 and w_in >= 0);

-- Realtime para que la pantalla grande sume en vivo
do $$ begin
  alter publication supabase_realtime add table public.mediciones;
exception when duplicate_object then null; end $$;
