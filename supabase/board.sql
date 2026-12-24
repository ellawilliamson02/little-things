-- Staging migration, after social.sql. No new logins or studio memberships.
begin;
create table public.social_notes(
 topic text not null check(topic in ('analysis','insight','research','context','experiment','enrichment')),
 subject text not null check(length(subject) between 1 and 180),
 revision int not null, request_id uuid unique not null,
 changed timestamptz not null default clock_timestamp(), body jsonb not null,
 primary key(topic,subject,revision)
);
alter table public.social_notes enable row level security;
revoke all on public.social_notes from public,anon,authenticated;
grant select on public.social_notes to authenticated;
create policy member on public.social_notes for select to authenticated using(exists(select from public.studio_members));
create table studio_private.dismissed(idea uuid primary key, fingerprint bytea not null, token uuid unique not null);
create function studio_private.fingerprint(t text) returns bytea language sql immutable set search_path='' as $$
 select sha256(convert_to(regexp_replace(lower(t),'[^[:alnum:]]','','g'),'UTF8'))
$$;
create function studio_private.purpose(t text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(t,'') in ('','Discovery and inspiration','Creative taste','Personal connection','Product desire','Process and anticipation')
$$;
create or replace function studio_private.revise(i uuid,expected int,token uuid,draft jsonb,why text,manual boolean)
returns int language plpgsql security definer set search_path='' as $$
declare prev public.social_revisions; prior public.social_revisions; k text; st text:=draft->>'status';
begin
 perform pg_advisory_xact_lock(21988672);
 if i is null or expected is null or expected<0 or token is null or draft is null or jsonb_typeof(draft)<>'object'
 or length(draft::text)>12000 or exists(select from jsonb_each(draft) where jsonb_typeof(value)<>'string')
 then raise exception 'Invalid idea'; end if;
 if exists(select from studio_private.dismissed where idea=i) then
   if manual and st='deleted' and exists(select from studio_private.dismissed where idea=i and dismissed.token=revise.token) then return expected+1; end if;
   raise exception 'Removed';
 end if;
 select * into prior from public.social_revisions where request_id=token;
 if found then
   if prior.idea=i and prior.body=draft and prior.human=manual and prior.reason=why and prior.revision=expected+1
   then return prior.revision; end if;
   raise exception 'Request already used';
 end if;
 select * into prev from public.social_revisions where idea=i order by revision desc limit 1;
 if coalesce(prev.revision,0)<>expected then raise exception 'Revision conflict'; end if;
 if manual and st='deleted' and expected>0 then
   insert into studio_private.dismissed values(i,studio_private.fingerprint(prev.body->>'title'),token);
   delete from public.social_revisions where idea=i;
   delete from public.social_notes where subject=i::text or body->>'idea'=i::text;
   return expected+1;
 end if;
 if nullif(trim(draft->>'title'),'') is null or st is null or st not in ('suggested','approved','completed','skipped')
 or not studio_private.purpose(draft->>'purpose') or not studio_private.purpose(draft->>'secondary')
 or coalesce(draft->>'platform','') not in ('','instagram','tiktok','both')
 or (nullif(draft->>'day','') is not null and (draft->>'day' !~ '^\d{4}-\d\d-\d\d$' or (draft->>'day')::date is null))
 or (draft ? 'rank' and draft->>'rank' !~ '^-?[0-9]+([.][0-9]+)?$')
 or coalesce(draft->>'skip','') not in ('','Not my style','Too much work','Already done it','Not right now')
 then raise exception 'Invalid board fields'; end if;
 if nullif(draft->>'post','') is not null and (st<>'completed' or not exists(select from public.studio_data where provenance='metricool_mcp' and kind='post' and source||'/'||entity=draft->>'post'))
 then raise exception 'Unknown post'; end if;
 if not manual then
   if nullif(draft->>'publishedUrl','') is not null or st<>'suggested' or prev.human or prev.body->>'status'<>'suggested' then raise exception 'Protected idea'; end if;
   foreach k in array array['concept','purpose','reason'] loop
    if nullif(trim(draft->>k),'') is null then raise exception 'Missing %',k; end if;
   end loop;
   if exists(select from studio_private.dismissed where fingerprint=studio_private.fingerprint(draft->>'title'))
    or exists(select from public.social_revisions where idea<>i and studio_private.fingerprint(body->>'title')=studio_private.fingerprint(draft->>'title'))
   then raise exception 'Duplicate title'; end if;
 end if;
 insert into public.social_revisions(idea,revision,request_id,human,reason,body) values(i,expected+1,token,manual,why,draft);
 return expected+1;
end $$;

create function studio_private.note(t text,s text,expected int,token uuid,b jsonb,manual boolean)
returns int language plpgsql security definer set search_path='' as $$
declare prior public.social_notes; r public.social_revisions;
begin
 perform pg_advisory_xact_lock(21988672);
 if manual is distinct from (t='context') or expected is null or b is null or jsonb_typeof(b)<>'object'
 or length(b::text)>8000 or nullif(trim(b->>'summary'),'') is null
 or not studio_private.purpose(b->>'purpose') or not studio_private.purpose(b->>'secondary')
 then raise exception 'Invalid note'; end if;
 select * into prior from public.social_notes where request_id=token;
 if found then
  if prior.topic=t and prior.subject=s and prior.body=b and prior.revision=expected+1 then return prior.revision; end if;
  raise exception 'Token reused';
 end if;
 if coalesce((select max(revision) from public.social_notes where topic=t and subject=s),0)<>expected then raise exception 'Revision conflict'; end if;
 if t in ('analysis','context') and not exists(select from public.studio_data where kind='post' and provenance='metricool_mcp' and source||'/'||entity=s)
 then raise exception 'Missing post'; end if;
 if t='analysis' and (coalesce(b->>'confidence','') not in ('low','medium','high') or nullif(b->>'inspected','') is null)
 then raise exception 'Missing evidence'; end if;
 if t='enrichment' then
   select * into r from public.social_revisions where idea=s::uuid order by revision desc limit 1;
   if not found or r.revision is distinct from (b->>'expectedIdea')::int or r.body->>'status' in ('completed','skipped')
    or nullif(r.body->>'purpose','') is not null or nullif(b->>'purpose','') is null then raise exception 'Protected idea'; end if;
 end if;
 if t='insight' and not exists(select from public.social_revisions where idea=(b->>'idea')::uuid) then raise exception 'Missing idea'; end if;
 insert into public.social_notes(topic,subject,revision,request_id,body) values(t,s,expected+1,token,b);
 return expected+1;
end $$;
create function public.social_context_note(s text,expected int,token uuid,b jsonb)
returns int language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.studio_members where user_id=auth.uid() and public.planner_owner()) then raise exception 'Member required'; end if;
 return studio_private.note('context',s,expected,token,b,true);
end $$;
create function studio_private.learn(t text,s text,expected int,token uuid,b jsonb)
returns int language sql security definer set search_path='' as $$
 select studio_private.note(t,s,expected,token,b,false)
$$;

-- Require an exact canonical link supplied by a partner, or an explicit post ID selected by them.
create function studio_private.match_post(i uuid, expected int, token uuid, post_key text)
returns int language plpgsql security definer set search_path='' as $$
declare r public.social_revisions;
begin
 perform pg_advisory_xact_lock(21988672);
 select * into r from public.social_revisions where request_id=token;
 if found and r.idea=i and r.revision=expected+1 and r.body->>'post'=post_key and r.reason='Matched publication' then return r.revision; end if;
 select * into r from public.social_revisions where idea=i order by revision desc limit 1;
 if not found or not r.human or r.revision<>expected or r.body->>'status'='skipped' or nullif(r.body->>'post','') is not null
 or not exists(select from public.studio_data where provenance='metricool_mcp' and kind='post' and source||'/'||entity=post_key
 and rtrim(url,'/')=rtrim(split_part(r.body->>'publishedUrl','?',1),'/'))
 then raise exception 'Unconfirmed publication'; end if;
 return studio_private.revise(i,expected,token,r.body||jsonb_build_object('post',post_key,'status','completed'),'Matched publication',true);
end $$;
create or replace function studio_private.social_context(since_day date) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'observations',(select jsonb_agg(to_jsonb(d)-array['gross','orders','refunds','starts','completed','currency','mode'] order by day) from public.studio_data d where source in ('instagram','tiktok') and provenance='metricool_mcp' and day>=since_day),
 'calendar',(select jsonb_agg(to_jsonb(r)-'request_id') from (select distinct on (idea) * from public.social_revisions order by idea,revision desc) r),
 'history',(select jsonb_agg(to_jsonb(r)-'request_id' order by changed) from public.social_revisions r),
 'notes',(select jsonb_agg(to_jsonb(n)-'request_id') from (select distinct on(topic,subject) * from public.social_notes order by topic,subject,revision desc)n),
 'status',(select jsonb_agg(s) from public.studio_sync s where source in ('instagram','tiktok')))
$$;
revoke all on function studio_private.note,studio_private.learn,studio_private.match_post,studio_private.fingerprint,studio_private.purpose,public.social_context_note from public,anon,authenticated,service_role;
grant execute on function studio_private.learn,studio_private.match_post to social_assistant;
grant execute on function public.social_context_note to authenticated;
notify pgrst,'reload schema';
commit;
