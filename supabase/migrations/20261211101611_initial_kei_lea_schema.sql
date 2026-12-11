-- KEI-LEA: esquema inicial para Supabase.
-- Ejecutar únicamente en un proyecto Supabase NUEVO de staging.
-- No importa ni modifica datos de Neon. Los IDs históricos de customers se conservan como TEXT.
-- La API de Hono debe usar SUPABASE_SERVICE_ROLE_KEY solo en servidor y validar cada sesión/rol.

create table if not exists public.customers (
  id text primary key,
  name text not null,
  email text,
  code text not null unique,
  created_at timestamptz default now()
);
comment on table public.customers is 'Clientes con tarjeta de lealtad. id conserva el identificador histórico de Neon/Glide.';

create table if not exists public.rewards (
  id bigserial primary key,
  name text not null,
  description text,
  stamps_cost integer not null check (stamps_cost > 0),
  active boolean not null default true,
  image_key text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.stamp_events (
  id bigserial primary key,
  customer_id text not null references public.customers(id),
  kind text not null check (kind in ('stamp', 'redeem', 'visit')),
  amount integer not null,
  reward_id bigint,
  reward_name text,
  staff_id text,
  created_at timestamptz default now()
);
create index if not exists stamp_events_customer_idx
  on public.stamp_events (customer_id, created_at desc);

create table if not exists public.staff_members (
  email text primary key,
  user_id text unique,
  name text,
  role text not null default 'staff' check (role in ('admin', 'staff')),
  created_at timestamptz default now()
);

-- Nuevo ID de Supabase Auth separado del user_id histórico.
alter table public.staff_members
  add column if not exists supabase_user_id uuid;
create unique index if not exists staff_members_supabase_user_id_key
  on public.staff_members (supabase_user_id)
  where supabase_user_id is not null;

create table if not exists public.visit_codes (
  token text primary key,
  staff_id text,
  expires_at timestamptz not null,
  used_by text,
  used_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.files (
  id bigserial primary key,
  key text unique not null,
  owner_id text,
  name text not null,
  content_type text not null,
  byte_size bigint not null,
  created_at timestamptz default now()
);

-- Vincula una identidad autenticada de Supabase con el registro histórico del cliente.
-- Solo la API de servidor debe crear/consultar esta tabla, tras verificar correo confirmado.
create table if not exists public.account_links (
  supabase_user_id uuid primary key references auth.users(id) on delete cascade,
  customer_id text not null unique references public.customers(id) on delete cascade,
  linked_at timestamptz not null default now()
);

-- Bucket privado para imágenes de premios. La API de servidor realiza las operaciones.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'kei-lea-rewards',
  'kei-lea-rewards',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Denegar acceso directo desde el navegador. El backend autorizado usa service_role.
alter table public.customers enable row level security;
alter table public.rewards enable row level security;
alter table public.stamp_events enable row level security;
alter table public.staff_members enable row level security;
alter table public.visit_codes enable row level security;
alter table public.files enable row level security;
alter table public.account_links enable row level security;

revoke all on table
  public.customers, public.rewards, public.stamp_events, public.staff_members,
  public.visit_codes, public.files, public.account_links
from anon, authenticated;

grant all on table
  public.customers, public.rewards, public.stamp_events, public.staff_members,
  public.visit_codes, public.files, public.account_links
to service_role;

grant usage, select on all sequences in schema public to service_role;

-- No insertar aquí cuentas, premios de ejemplo ni contraseñas.
-- La importación de Neon se hará después de un respaldo verificado.
