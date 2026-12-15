-- Optional private profile photo for each customer.
alter table public.customers add column if not exists avatar_key text;
