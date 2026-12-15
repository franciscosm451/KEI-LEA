create or replace function public.kei_customer_balance(p_customer_id text)
returns integer
language sql
security definer
set search_path = ''
as $$
  select coalesce(sum(e.amount), 0)::integer
  from public.stamp_events e
  where e.customer_id = p_customer_id;
$$;

create or replace function public.kei_customer_summaries(p_customer_ids text[])
returns table(customer_id text, balance integer, last_activity timestamptz)
language sql
security definer
set search_path = ''
as $$
  select e.customer_id,
         coalesce(sum(e.amount), 0)::integer as balance,
         max(e.created_at) as last_activity
  from public.stamp_events e
  where e.customer_id = any(p_customer_ids)
  group by e.customer_id;
$$;

revoke all on function public.kei_customer_balance(text) from public, anon, authenticated;
revoke all on function public.kei_customer_summaries(text[]) from public, anon, authenticated;
grant execute on function public.kei_customer_balance(text) to service_role;
grant execute on function public.kei_customer_summaries(text[]) to service_role;