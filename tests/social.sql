-- Isolated fixture with a planner owner, membership, account data and a suggested idea.
\set ON_ERROR_STOP on
begin;
select set_config('request.jwt.claims',json_build_object('sub',user_id)::text,true) is not null from public.studio_members limit 1;
set local role authenticated;
do $$
declare r public.social_revisions; ident uuid; t uuid; v int; draft jsonb;
begin
 select * into strict r from public.social_revisions where body->>'status'='suggested' limit 1;
 if has_table_privilege('authenticated','public.social_revisions','insert')
 or has_table_privilege('anon','public.social_art','select')
 or has_function_privilege('anon','public.social_edit(uuid,integer,uuid,jsonb,text)','execute')
 then raise exception 'Public write or read';end if;
 foreach ident in array array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()] loop
   v=coalesce(current_setting('test.step',true)::int,0)+1;
   perform set_config('test.step',v::text,true);
   t=gen_random_uuid();
   draft=r.body||jsonb_build_object('title','Protected '||v,'status',(array['suggested','approved','skipped','completed'])[v]);
   perform public.social_edit(ident,0,t,draft,'Human change');
   perform public.social_edit(ident,0,t,draft,'Human change');
 end loop;
end $$;
reset role;
set local role social_assistant;
do $$
declare payload jsonb; x jsonb; r jsonb; t uuid=gen_random_uuid(); i uuid=gen_random_uuid(); n int=0; stamp timestamptz; orig jsonb;
begin
 payload=studio_private.social_context('2000-01-01');
 if exists(select from jsonb_array_elements(payload->'observations') b where b->>'source' not in ('instagram','tiktok'))
 or has_table_privilege('social_assistant','public.studio_data','select')
 or has_table_privilege('social_assistant','public.social_revisions','update')
 or has_function_privilege('social_assistant','studio_private.ingest(text,timestamptz,text,jsonb,text)','execute')
 or has_function_privilege('social_assistant','studio_private.revise(uuid,integer,uuid,jsonb,text,boolean)','execute')
 then raise exception 'Scope violation'; end if;
 for r in select value from jsonb_array_elements(payload->'calendar') where value->'body'->>'title' like 'Protected %' loop
   begin
     perform studio_private.propose((r->>'idea')::uuid,1,t,r->'body'||'{"status":"suggested"}','Attempt overwrite');
     raise exception 'Unsafe edit';
   exception when others then if sqlerrm<>'Protected idea' then raise; end if; n=n+1; end;
 end loop;
 if n<>4 then raise exception 'Protection cases missing';end if;
 x=payload->'calendar'->0->'body'||'{"title":"New suggestion","status":"suggested"}';
 perform studio_private.propose(i,0,t,x,'New draft');
 perform studio_private.propose(i,0,t,x,'New draft');
 perform studio_private.propose(i,1,gen_random_uuid(),x||'{"hook":"A fresh opening"}','Updated hook');
 begin
   perform studio_private.propose(i,1,gen_random_uuid(),x,'Conflict');
   raise exception 'Stale update';
 exception when others then if sqlerrm<>'Revision conflict' then raise;end if;end;
 begin
   perform studio_private.propose(gen_random_uuid(),0,gen_random_uuid(),x,'Duplicate');
   raise exception 'Unsafe duplicate';
 exception when others then if sqlerrm<>'Duplicate title' then raise;end if;end;
 select value into strict orig from jsonb_array_elements(payload->'observations') where value->>'kind'='account' and value->>'source'='instagram' limit 1;
 stamp=clock_timestamp();
 x=jsonb_build_array(jsonb_strip_nulls(orig)||'{"social":{"publishedCount":1}}');
 perform studio_private.collect('instagram',stamp,x);
 perform studio_private.collect('instagram',stamp,jsonb_build_array(x->0||'{"social":{"publishedCount":2}}'));
 perform studio_private.collect('instagram',clock_timestamp(),'[]','source unavailable');
 payload=studio_private.social_context('2000-01-01');
 if not exists(select from jsonb_array_elements(payload->'observations') b where b->>'day'=orig->>'day' and b->'social'->>'publishedCount'='1' and (b->>'observed')::timestamptz=stamp)
 or not exists(select from jsonb_array_elements(payload->'status') s where s->>'issue'='source unavailable' and (s->>'succeeded')::timestamptz=stamp)
 then raise exception 'Failed preservation';end if;
end $$;
reset role;
select set_config('request.jwt.claims',json_build_object('sub',gen_random_uuid())::text,true) is not null;
set local role authenticated;
do $$begin
 if exists(select from public.social_art) or exists(select from public.social_revisions) or exists(select from public.studio_data)
 then raise exception 'Leaked data';end if;
 begin
 perform public.social_edit(gen_random_uuid(),0,gen_random_uuid(),'{}','Unauthorized');
 raise exception 'Unprotected';
 exception when insufficient_privilege then null;end;
end $$;
rollback;
