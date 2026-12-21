create schema planner_private;
revoke all on schema planner_private from public, anon, authenticated;
create table planner_private.invite(singleton boolean primary key default true check(singleton), email text unique not null, code uuid default gen_random_uuid(), owner_id uuid unique);
create function public.invited_email(invitation uuid) returns text language sql stable security definer set search_path='' as $$
 select email from planner_private.invite where code=invitation and owner_id is null
$$;
revoke all on function public.invited_email(uuid) from public,anon,authenticated;
grant execute on function public.invited_email(uuid) to service_role;
create function planner_private.bind_account() returns trigger language plpgsql security definer set search_path='' as $$
begin
 update planner_private.invite set owner_id=new.id,code=null
 where lower(new.email)=email and owner_id is null and exists (select 1 from auth.users u where u.id=new.id and u.raw_app_meta_data->>'little_things_owner'='true' and u.email_confirmed_at is not null);
 if not found then raise exception 'Private registration'; end if;
 return new;
end $$;
create constraint trigger planner_account after insert on auth.users deferrable initially deferred for each row execute function planner_private.bind_account();
create function public.planner_owner() returns boolean language sql security definer stable set search_path='' as $$
 select exists(select 1 from planner_private.invite i join auth.users u on u.id=i.owner_id where u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=i.email and u.deleted_at is null)
$$;
revoke all on function public.planner_owner() from public,anon;
grant execute on function public.planner_owner() to authenticated;
create table public.planner_items(owner_id uuid not null default auth.uid() references auth.users(id),id text not null,body jsonb not null,primary key(owner_id,id));
create table public.planner_writes(owner_id uuid not null default auth.uid() references auth.users(id),batch uuid not null,primary key(owner_id,batch));
alter table public.planner_items enable row level security;
alter table public.planner_writes enable row level security;
revoke all on public.planner_items, public.planner_writes from public, anon,authenticated;
grant select,insert,update on public.planner_items to authenticated;
grant select,insert on public.planner_writes to authenticated;
create policy owner_only on public.planner_items for all to authenticated using(owner_id=(select auth.uid()) and (select public.planner_owner())) with check(owner_id=(select auth.uid()) and (select public.planner_owner()));
create policy owner_only on public.planner_writes for all to authenticated using(owner_id=(select auth.uid()) and (select public.planner_owner())) with check(owner_id=(select auth.uid()) and (select public.planner_owner()));
create function public.apply_changes(batch_id uuid,changes jsonb) returns void language plpgsql security invoker set search_path='' as $$
begin
 insert into public.planner_writes(batch) values(batch_id) on conflict do nothing;
 if not found then return; end if;
 insert into public.planner_items(id,body) select key,value from jsonb_each(changes) order by key
 on conflict(owner_id,id) do update set body=public.planner_items.body||excluded.body;
end $$;
revoke all on function public.apply_changes(uuid,jsonb) from public,anon;
grant execute on function public.apply_changes(uuid,jsonb) to authenticated;
