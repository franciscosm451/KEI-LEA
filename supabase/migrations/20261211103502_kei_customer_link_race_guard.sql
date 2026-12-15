create or replace function public.kei_resolve_customer(
  p_user_id uuid,
  p_email text,
  p_name text,
  p_new_code text
) returns setof public.customers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer public.customers%rowtype;
  v_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(pg_catalog.lower(p_email), 0)
  );

  select c.* into v_customer
  from public.account_links l
  join public.customers c on c.id = l.customer_id
  where l.supabase_user_id = p_user_id;

  if found then
    return next v_customer;
    return;
  end if;

  select count(*) into v_count
  from public.customers c
  where pg_catalog.lower(c.email) = pg_catalog.lower(p_email);

  if v_count > 1 then
    raise exception 'EMAIL_MATCHES_MULTIPLE_CUSTOMERS';
  elsif v_count = 1 then
    select c.* into strict v_customer
    from public.customers c
    where lower(c.email) = lower(p_email)
    limit 1;

    insert into public.account_links(supabase_user_id, customer_id)
    values (p_user_id, v_customer.id);
    return next v_customer;
    return;
  end if;

  insert into public.customers(id, name, email, code)
  values (p_user_id::text, coalesce(nullif(trim(p_name), ''), split_part(p_email, '@', 1)), pg_catalog.lower(p_email), p_new_code)
  returning * into v_customer;

  insert into public.account_links(supabase_user_id, customer_id)
  values (p_user_id, v_customer.id);

  return next v_customer;
end;
$$;

revoke all on function public.kei_resolve_customer(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.kei_resolve_customer(uuid,text,text,text) to service_role;
