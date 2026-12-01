-- ════════════════════════════════════════════════════════════════
--  LOCALIS AI · Reparto con GPS propio y panel de cada empresa (Supabase / PostgreSQL)
--
--  Ejecutar UNA vez en: Supabase → SQL Editor → New query → Run.
--  REQUISITO: haber ejecutado antes supabase/stella.sql (las empresas son las fichas de stella_businesses).
--  Es SEGURO volver a ejecutarlo: todo usa "if not exists". NO borra ni modifica filas existentes.
--
--  Qué crea:
--    business_panels   ajustes del panel de cada empresa (módulos, color, versión del enlace)
--    fleet_drivers     repartidores de cada empresa y su última posición GPS
--    fleet_deliveries  pedidos / entregas con su estado y el repartidor asignado
--
--  Seguridad: RLS activado y SIN políticas → la clave pública (anon) no puede leer ni escribir.
--  Solo el servidor de la web (service_role) accede. Los enlaces del panel, del repartidor y de
--  seguimiento van firmados (HMAC) y cada consulta filtra SIEMPRE por la empresa del enlace.
--  Privacidad: solo se guarda la ÚLTIMA posición de cada repartidor (no hay histórico de rutas).
-- ════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

create table if not exists public.business_panels (
  business_id   text primary key references public.stella_businesses (id) on delete cascade,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  modules       text[] not null default '{reparto,stella}',
  brand_color   text not null default '#22d3ee' check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  link_version  integer not null default 1 check (link_version between 1 and 100000)  -- súbelo para anular enlaces antiguos
);
alter table public.business_panels enable row level security;

create table if not exists public.fleet_drivers (
  id             uuid primary key default gen_random_uuid(),
  business_id    text not null references public.stella_businesses (id) on delete cascade,
  created_at     timestamptz not null default now(),
  name           text not null check (char_length(name) between 1 and 80),
  phone          text check (char_length(phone) <= 40),
  active         boolean not null default true,
  sharing        boolean not null default false,
  last_lat       double precision check (last_lat between -90 and 90),
  last_lng       double precision check (last_lng between -180 and 180),
  last_accuracy  real,
  last_speed     real,
  last_at        timestamptz
);
create index if not exists fleet_drivers_business_idx on public.fleet_drivers (business_id);
alter table public.fleet_drivers enable row level security;

create table if not exists public.fleet_deliveries (
  id              uuid primary key default gen_random_uuid(),
  business_id     text not null references public.stella_businesses (id) on delete cascade,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  customer_name   text not null check (char_length(customer_name) between 1 and 120),
  customer_phone  text check (char_length(customer_phone) <= 40),
  address         text not null check (char_length(address) between 3 and 240),
  notes           text check (char_length(notes) <= 500),
  status          text not null default 'pendiente'
                  check (status in ('pendiente', 'asignado', 'en_camino', 'entregado', 'cancelado')),
  driver_id       uuid references public.fleet_drivers (id) on delete set null,
  dest_lat        double precision check (dest_lat between -90 and 90),
  dest_lng        double precision check (dest_lng between -180 and 180),
  picked_at       timestamptz,
  delivered_at    timestamptz
);
create index if not exists fleet_deliveries_business_idx on public.fleet_deliveries (business_id, created_at desc);
create index if not exists fleet_deliveries_driver_idx on public.fleet_deliveries (driver_id, status);
alter table public.fleet_deliveries enable row level security;

grant select, insert, update, delete on public.business_panels, public.fleet_drivers, public.fleet_deliveries to service_role;
revoke all on public.business_panels, public.fleet_drivers, public.fleet_deliveries from anon, authenticated;

notify pgrst, 'reload schema';
