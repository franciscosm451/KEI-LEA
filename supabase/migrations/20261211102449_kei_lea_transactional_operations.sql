-- KEI-LEA: operaciones transaccionales para la API Hono.
-- Estas funciones solo se pueden invocar con la clave privilegiada del backend.
-- No importan, actualizan ni eliminan datos históricos.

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
  where lower(c.email) = lower(p_email);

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
  values (p_user_id::text, coalesce(nullif(trim(p_name), ''), split_part(p_email, '@', 1)), lower(p_email), p_new_code)
  returning * into v_customer;

  insert into public.account_links(supabase_user_id, customer_id)
  values (p_user_id, v_customer.id);

  return next v_customer;
end;
$$;

create or replace function public.kei_add_stamp(
  p_customer_id text,
  p_amount integer,
  p_staff_user_id uuid
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id bigint;
begin
  if p_amount < 1 or p_amount > 10 then
    raise exception 'INVALID_STAMP_AMOUNT';
  end if;

  perform 1 from public.staff_members
  where supabase_user_id = p_staff_user_id;
  if not found then raise exception 'STAFF_NOT_LINKED'; end if;

  perform 1 from public.customers where id = p_customer_id for update;
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;

  insert into public.stamp_events(customer_id, kind, amount, staff_id)
  values (p_customer_id, 'stamp', p_amount, p_staff_user_id::text)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

create or replace function public.kei_redeem_reward(
  p_customer_id text,
  p_reward_id bigint,
  p_staff_user_id uuid
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reward public.rewards%rowtype;
  v_balance integer;
  v_event_id bigint;
begin
  perform 1 from public.staff_members
  where supabase_user_id = p_staff_user_id;
  if not found then raise exception 'STAFF_NOT_LINKED'; end if;

  perform 1 from public.customers where id = p_customer_id for update;
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;

  select * into v_reward from public.rewards
  where id = p_reward_id and active
  for share;
  if not found then raise exception 'REWARD_NOT_AVAILABLE'; end if;

  select coalesce(sum(amount), 0)::integer into v_balance
  from public.stamp_events where customer_id = p_customer_id;

  if v_balance < v_reward.stamps_cost then
    raise exception 'INSUFFICIENT_STAMPS';
  end if;

  insert into public.stamp_events(customer_id, kind, amount, reward_id, reward_name, staff_id)
  values (p_customer_id, 'redeem', -v_reward.stamps_cost, v_reward.id, v_reward.name, p_staff_user_id::text)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

create or replace function public.kei_register_visit(
  p_customer_id text,
  p_token text
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff_id text;
  v_event_id bigint;
begin
  perform 1 from public.customers where id = p_customer_id for update;
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;

  if exists (
    select 1 from public.stamp_events
    where customer_id = p_customer_id
      and kind = 'visit'
      and created_at > now() - interval '20 hours'
  ) then
    raise exception 'VISIT_COOLDOWN';
  end if;

  update public.visit_codes
  set used_by = p_customer_id, used_at = now()
  where token = p_token and used_at is null and expires_at > now()
  returning staff_id into v_staff_id;

  if not found then raise exception 'VISIT_CODE_INVALID_OR_USED'; end if;

  insert into public.stamp_events(customer_id, kind, amount, staff_id)
  values (p_customer_id, 'visit', 1, v_staff_id)
  returning id into v_event_id;

  return v_event_id;
end;
$$;

create or replace function public.kei_undo_last_event(
  p_customer_id text
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id bigint;
begin
  perform 1 from public.customers where id = p_customer_id for update;
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;

  select id into v_event_id
  from public.stamp_events
  where customer_id = p_customer_id
  order by created_at desc, id desc
  limit 1
  for update;

  if v_event_id is null then raise exception 'NO_RECENT_EVENT'; end if;

  delete from public.stamp_events
  where id = v_event_id and created_at > now() - interval '30 minutes';

  if not found then raise exception 'UNDO_WINDOW_EXPIRED'; end if;
  return v_event_id;
end;
$$;

create or replace function public.kei_create_visit_code(
  p_token text,
  p_staff_user_id uuid
) returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expires timestamptz;
begin
  perform 1 from public.staff_members
  where supabase_user_id = p_staff_user_id;
  if not found then raise exception 'STAFF_NOT_LINKED'; end if;

  insert into public.visit_codes(token, staff_id, expires_at)
  values (p_token, p_staff_user_id::text, now() + interval '3 minutes')
  returning expires_at into v_expires;

  return v_expires;
end;
$$;

revoke all on function public.kei_resolve_customer(uuid,text,text,text) from public, anon, authenticated;
revoke all on function public.kei_add_stamp(text,integer,uuid) from public, anon, authenticated;
revoke all on function public.kei_redeem_reward(text,bigint,uuid) from public, anon, authenticated;
revoke all on function public.kei_register_visit(text,text) from public, anon, authenticated;
revoke all on function public.kei_undo_last_event(text) from public, anon, authenticated;
revoke all on function public.kei_create_visit_code(text,uuid) from public, anon, authenticated;

grant execute on function public.kei_resolve_customer(uuid,text,text,text) to service_role;
grant execute on function public.kei_add_stamp(text,integer,uuid) to service_role;
grant execute on function public.kei_redeem_reward(text,bigint,uuid) to service_role;
grant execute on function public.kei_register_visit(text,text) to service_role;
grant execute on function public.kei_undo_last_event(text) to service_role;
grant execute on function public.kei_create_visit_code(text,uuid) to service_role;
