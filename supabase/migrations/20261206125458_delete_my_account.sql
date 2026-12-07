-- "Delete account" (auth spec AC24): deletes the signed-in user. The user tables
-- reference auth.users with on delete cascade, so all their rows go too.
-- security definer, because clients can't touch auth.users.
--
-- Rollback: drop function public.delete_my_account();

create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
