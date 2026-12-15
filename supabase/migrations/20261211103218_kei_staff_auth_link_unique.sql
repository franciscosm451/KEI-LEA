create unique index if not exists staff_members_supabase_user_id_uidx
on public.staff_members (supabase_user_id)
where supabase_user_id is not null;
