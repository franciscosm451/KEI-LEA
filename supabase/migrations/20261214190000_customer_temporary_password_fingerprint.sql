alter table public.customers
  add column if not exists temporary_password_fingerprint text;