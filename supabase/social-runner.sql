-- Apply once with an independently provisioned SCRAM password, never committed.
begin;
create role lt_social_runner login inherit nocreatedb nocreaterole noreplication connection limit 8;
grant social_assistant to lt_social_runner;
alter role lt_social_runner set search_path = pg_catalog;
alter role lt_social_runner set statement_timeout='12s';

-- Only digests of opaque, random codes and refresh/access tokens. Removing
-- Studio membership revokes outstanding grants through the foreign key.
create table studio_private.mcp_grants (
 digest text primary key check(length(digest)=64),
 partner uuid not null references public.studio_members(user_id) on delete cascade,
 kind text not null check (kind in ('code','access','refresh')),
 client text not null, redirect text not null,
 challenge text not null, expires timestamptz not null
);
revoke all on studio_private.mcp_grants from public,anon,authenticated,service_role;
alter table studio_private.mcp_grants enable row level security;
grant select,insert,delete on studio_private.mcp_grants to lt_social_runner;
create policy token_store on studio_private.mcp_grants to lt_social_runner using(true) with check(true);
do $$begin
 if has_table_privilege('lt_social_runner','public.planner_items','select')
 or has_table_privilege('lt_social_runner','public.studio_data','select')
 or has_table_privilege('lt_social_runner','public.social_revisions','insert')
 or has_function_privilege('lt_social_runner','studio_private.ingest(text,timestamptz,text,jsonb,text)','execute')
 or (select count(*) from pg_proc where pronamespace='studio_private'::regnamespace and has_function_privilege('lt_social_runner',oid,'execute'))<>5
 then raise exception 'Unexpected runner permissions'; end if;
end $$;
commit;
