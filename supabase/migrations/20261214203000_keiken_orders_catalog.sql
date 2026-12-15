-- KEIKEN Kado: catálogo y pedidos.
-- Esta migración se versiona en la rama de prueba; no se aplica a Supabase automáticamente.
create table if not exists public.menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 80),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.menu_categories(id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  price_cents integer not null check (price_cents >= 0),
  image_key text,
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists menu_items_category_sort_idx on public.menu_items(category_id, sort_order);

create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  fee_cents integer not null default 0 check (fee_cents >= 0),
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_settings (
  id boolean primary key default true check (id),
  whatsapp_phone text,
  pickup_enabled boolean not null default true,
  delivery_enabled boolean not null default true,
  minimum_order_cents integer not null default 0 check (minimum_order_cents >= 0),
  updated_at timestamptz not null default now()
);
insert into public.order_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity unique,
  customer_id text not null references public.customers(id),
  customer_name text not null,
  customer_phone text not null,
  fulfillment_type text not null check (fulfillment_type in ('pickup','delivery')),
  delivery_zone_id uuid references public.delivery_zones(id) on delete set null,
  delivery_zone_name text,
  delivery_address text,
  delivery_notes text,
  subtotal_cents integer not null check (subtotal_cents >= 0),
  delivery_fee_cents integer not null default 0 check (delivery_fee_cents >= 0),
  total_cents integer not null check (total_cents = subtotal_cents + delivery_fee_cents),
  status text not null default 'new' check (status in ('new','confirmed','preparing','ready','completed','cancelled')),
  whatsapp_opened_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (fulfillment_type = 'pickup' and delivery_address is null)
    or (fulfillment_type = 'delivery' and delivery_address is not null and length(trim(delivery_address)) > 4)
  )
);
create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_customer_created_idx on public.orders(customer_id, created_at desc);
create index if not exists orders_status_created_idx on public.orders(status, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  item_name text not null,
  quantity integer not null check (quantity between 1 and 50),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  selected_options jsonb not null default '[]'::jsonb check (jsonb_typeof(selected_options) = 'array'),
  line_total_cents integer not null check (line_total_cents = quantity * unit_price_cents),
  created_at timestamptz not null default now()
);
create index if not exists order_items_order_idx on public.order_items(order_id);

alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.order_settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

revoke all on table public.menu_categories, public.menu_items, public.delivery_zones,
  public.order_settings, public.orders, public.order_items from anon, authenticated;
grant all on table public.menu_categories, public.menu_items, public.delivery_zones,
  public.order_settings, public.orders, public.order_items to service_role;
grant usage, select on all sequences in schema public to service_role;
