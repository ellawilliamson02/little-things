-- Run via psql only on an isolated, populated test database with a member.
\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claims', json_build_object('sub',user_id)::text,true) is not null from public.studio_members limit 1;
set local role authenticated;
do $$ begin
 if not public.planner_owner() or not exists(select from public.studio_data)
 then raise exception 'Expected enrolled owner'; end if;
end $$;
reset role;
do $$ begin
 if has_function_privilege('authenticated','studio_private.ingest(text,timestamptz,text,jsonb,text)','execute')
 or has_table_privilege('authenticated','public.studio_members','INSERT')
 or has_table_privilege('anon','public.studio_data','SELECT')
 or has_table_privilege('studio_writer','public.studio_data','SELECT')
 then raise exception 'Unexpected privilege'; end if;
end $$;
reset role;
delete from public.studio_members;
set local role authenticated;
do $$ begin
 if exists(select from public.studio_data) or exists(select from public.studio_sync)
 then raise exception 'Access without membership'; end if;
end $$;
reset role;
do $$
declare r public.studio_data; before_count bigint; last_success timestamptz;
begin
 select * into strict r from public.studio_data limit 1;
 select count(*) into before_count from public.studio_data;
 select succeeded into last_success from public.studio_sync where source=r.source;
 perform studio_private.ingest(r.source,r.observed,r.provenance,jsonb_build_array(r));
 perform studio_private.ingest(r.source,clock_timestamp(),r.provenance,'[]','incomplete');
 if (select count(*) from public.studio_data)<>before_count
 or not exists(select from public.studio_sync where source=r.source and issue='incomplete' and succeeded=last_success)
 then raise exception 'Replay or failure handling'; end if;
end $$;
rollback;
