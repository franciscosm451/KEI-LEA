create or replace function public.kei_import_historical_data(
  p_customers jsonb,
  p_rewards jsonb,
  p_stamp_events jsonb,
  p_staff_members jsonb,
  p_visit_codes jsonb,
  p_files jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  lock table public.customers, public.rewards, public.stamp_events,
    public.staff_members, public.visit_codes, public.files, public.account_links
    in exclusive mode;

  if exists(select 1 from public.customers)
    or exists(select 1 from public.rewards)
    or exists(select 1 from public.stamp_events)
    or exists(select 1 from public.staff_members)
    or exists(select 1 from public.visit_codes)
    or exists(select 1 from public.files)
    or exists(select 1 from public.account_links) then
    raise exception 'TARGET_NOT_EMPTY';
  end if;

  insert into public.customers
  select * from pg_catalog.jsonb_populate_recordset(null::public.customers, coalesce(p_customers, '[]'::jsonb));

  insert into public.rewards
  select * from pg_catalog.jsonb_populate_recordset(null::public.rewards, coalesce(p_rewards, '[]'::jsonb));

  insert into public.staff_members(email, user_id, name, role, created_at)
  select email, user_id, name, role, created_at
  from pg_catalog.jsonb_populate_recordset(null::public.staff_members, coalesce(p_staff_members, '[]'::jsonb));

  insert into public.stamp_events
  select * from pg_catalog.jsonb_populate_recordset(null::public.stamp_events, coalesce(p_stamp_events, '[]'::jsonb));

  insert into public.visit_codes
  select * from pg_catalog.jsonb_populate_recordset(null::public.visit_codes, coalesce(p_visit_codes, '[]'::jsonb));

  insert into public.files
  select * from pg_catalog.jsonb_populate_recordset(null::public.files, coalesce(p_files, '[]'::jsonb));

  perform public.kei_reset_sequences();

  select pg_catalog.jsonb_build_object(
    'customers', (select count(*) from public.customers),
    'rewards', (select count(*) from public.rewards),
    'stamp_events', (select count(*) from public.stamp_events),
    'staff_members', (select count(*) from public.staff_members),
    'visit_codes', (select count(*) from public.visit_codes),
    'files', (select count(*) from public.files)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.kei_import_historical_data(jsonb,jsonb,jsonb,jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.kei_import_historical_data(jsonb,jsonb,jsonb,jsonb,jsonb,jsonb) to service_role;
