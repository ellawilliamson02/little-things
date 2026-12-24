-- Run only with a disposable member fixture, after tests/social.sql.
begin;
set local role social_assistant;
do $$
declare i uuid:=gen_random_uuid(); token uuid:=gen_random_uuid(); p jsonb;
begin
 if has_table_privilege('social_assistant','public.planner_items','select')
 or has_table_privilege('social_assistant','public.social_notes','insert')
 or has_function_privilege('social_assistant','public.social_context_note(text,integer,uuid,jsonb)','execute')
 then raise exception 'Scope violation'; end if;
 select jsonb_build_object('summary','Cover only','confidence','low','inspected','cover') into p;
 perform studio_private.learn('research','test',0,token,p);
 perform studio_private.learn('research','test',0,token,p);
 begin
  perform studio_private.learn('context','test',0,i,p);
  raise exception 'Spoofed a partner';
 exception when others then if sqlerrm<>'Invalid note' then raise;end if;end;
end $$;
reset role;
select set_config('request.jwt.claims',json_build_object('sub',user_id)::text,true) is not null from public.studio_members limit 1;
select set_config('test.idea',gen_random_uuid()::text,true) is not null;
set local role authenticated;
select public.social_edit(current_setting('test.idea')::uuid,0,gen_random_uuid(),'{"title":"A quick doodle","status":"suggested"}','Added');
reset role;
set local role social_assistant;
select studio_private.learn('enrichment',current_setting('test.idea'),0,gen_random_uuid(),'{"summary":"Swatch test","purpose":"Creative taste","expectedIdea":1}');
reset role;
set local role authenticated;
select public.social_edit(current_setting('test.idea')::uuid,1,gen_random_uuid(),'{"status":"deleted"}','Removed');
reset role;
do $$begin
 if exists(select from public.social_notes where subject=current_setting('test.idea')) or
 exists(select from public.social_revisions where idea=current_setting('test.idea')::uuid)
 then raise exception 'Deletion incomplete'; end if;
end $$;
rollback;
