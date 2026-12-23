-- Proposed migration after studio.sql. No login or membership changes.
begin;
create role social_assistant nologin;
grant usage on schema studio_private to social_assistant;
alter table public.studio_data add column social jsonb;
create table public.social_art (
 source text not null, entity text not null, webp text not null
 check(length(webp)<=60000 and webp ~ '^UklGR[A-Za-z0-9+/=]+$'),
 primary key(source,entity)
);
create table public.social_revisions (
 idea uuid not null, revision int not null, request_id uuid unique not null,
 changed timestamptz not null default clock_timestamp(),
 human boolean not null, reason text not null check(length(trim(reason)) between 1 and 600),
 body jsonb not null, primary key(idea,revision)
);
alter table public.social_revisions enable row level security;
alter table public.social_art enable row level security;
revoke all on public.social_revisions,public.social_art from public,anon,authenticated;
grant select on public.social_revisions,public.social_art to authenticated;
create policy member on public.social_revisions for select to authenticated using(exists(select from public.studio_members));
create policy member on public.social_art for select to authenticated using(exists(select from public.studio_members));

-- The two entry points determine authorship, never a client flag.
create function studio_private.revise(i uuid, expected int, token uuid, draft jsonb, why text, manual boolean)
returns int language plpgsql security definer set search_path='' as $$
declare last_row public.social_revisions; prior public.social_revisions; k text;
begin
 if i is null or expected is null or expected<0 or draft is null or jsonb_typeof(draft)<>'object'
 or length(draft::text)>12000 then raise exception 'Invalid idea'; end if;
 perform pg_advisory_xact_lock(21988672);
 perform pg_advisory_xact_lock(hashtextextended(i::text,0));
 select * into prior from public.social_revisions where request_id=token;
 if found then
   if prior.idea=i and prior.body=draft and prior.human=manual and prior.reason=why and prior.revision=expected+1
   then return prior.revision; end if;
   raise exception 'Request already used';
 end if;
 select * into last_row from public.social_revisions where idea=i order by revision desc limit 1;
 if coalesce(last_row.revision,0)<>expected then raise exception 'Revision conflict'; end if;
 foreach k in array array['day','platform','format','title','hook','concept','progression','payoff','purpose','reason','effort','status'] loop
   if jsonb_typeof(draft->k) is distinct from 'string' or nullif(trim(draft->>k),'') is null then raise exception 'Missing %',k; end if;
 end loop;
 if draft->>'day' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or (draft->>'day')::date is null
 or coalesce(draft->>'secondary','') not in ('','Discovery and inspiration','Creative taste','Personal connection','Product desire','Process and anticipation')
 or draft->>'platform' not in ('instagram','tiktok','both')
 or draft->>'purpose' not in ('Discovery and inspiration','Creative taste','Personal connection','Product desire','Process and anticipation')
 or draft->>'status' not in ('suggested','approved','completed','skipped')
 or exists(select from jsonb_each(draft) where jsonb_typeof(value)<>'string')
 then raise exception 'Invalid fields'; end if;
 if not manual and (draft->>'status'<>'suggested' or last_row.human or last_row.body->>'status'<>'suggested')
 then raise exception 'Protected idea'; end if;
 if not manual and exists(select from (select distinct on(idea) idea,body from public.social_revisions order by idea,revision desc) t
 where t.idea<>i and lower(trim(t.body->>'title'))=lower(trim(draft->>'title')) and t.body->>'status'<>'skipped')
 then raise exception 'Duplicate title'; end if;
 insert into public.social_revisions(idea,revision,request_id,human,reason,body)
 values(i,expected+1,token,manual,why,draft);
 return expected+1;
end $$;
create function public.social_edit(i uuid,expected int,token uuid,draft jsonb,why text)
returns int language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.studio_members where user_id=auth.uid() and public.planner_owner())
 then raise exception 'Member required' using errcode='42501'; end if;
 return studio_private.revise(i,expected,token,draft,why,true);
end $$;
create function studio_private.propose(i uuid,expected int,token uuid,draft jsonb,why text)
returns int language sql security definer set search_path='' as $$
 select studio_private.revise(i,expected,token,draft,why,false)
$$;

-- One complete source batch, including observations from older account days.
create function studio_private.collect(network text, stamp timestamptz, batch jsonb, failure text default null)
returns void language plpgsql security definer set search_path='' as $$
declare item jsonb; attr text; info jsonb; existing timestamptz; fresh jsonb := '[]';
begin
 if network not in ('instagram','tiktok') or network is null then raise exception 'Social sources only'; end if;
 perform pg_advisory_xact_lock(hashtextextended(network,1));
 if failure is not null then
   perform studio_private.ingest(network,stamp,'metricool_mcp','[]',failure);return;
 end if;
 if not exists(select from jsonb_array_elements(batch) b where b->>'kind'='account' and b->>'entity'='9167084')
 then raise exception 'Missing brand account'; end if;
 for item in select value from jsonb_array_elements(batch) loop
   info=coalesce(item->'social','{}');
   if jsonb_typeof(info)<>'object' or (item->>'kind'='post' and (
     item->>'entity' !~ '^[0-9]+$' or item->>'url' !~ ('^https://(www[.])?'||network||'[.]com/')
     or (item->>'views' is null and item->>'reach' is null and info->>'impressions' is null)))
   or jsonb_typeof(item->'entity') is distinct from 'string' or item->>'kind' not in ('post','account')
   or (item->>'kind'='account' and item->>'entity'<>'9167084')
   or item ?| array['gross','orders','refunds','starts','completed','currency','mode']
   or (network='instagram' and item->>'visits' is not null)
   or (network='tiktok' and (item->>'follows' is not null or
        (item->>'published'<'2026-11-19' and item->>'saves' is not null)))
   then raise exception 'Invalid social record'; end if;
   foreach attr in array array['search','forYou','completion'] loop
     if info->>attr is not null and (jsonb_typeof(info->attr)<>'number' or (info->>attr)::numeric not between 0 and 1) then raise exception 'Invalid fraction'; end if;
   end loop;
   if exists(select from jsonb_each(info) where jsonb_typeof(value) in ('object','array'))
   or (info->>'purpose' is not null and (info->>'purpose' not in ('Discovery and inspiration','Creative taste','Personal connection','Product desire','Process and anticipation') or info->>'confidence' is null))
   or (info->>'watch')::numeric<0 or (info->>'watchTotal')::numeric<0
   then raise exception 'Invalid metadata'; end if;
   if info->>'confidence' is not null and info->>'confidence' not in ('low','medium','high')
   then raise exception 'Invalid confidence'; end if;
   select observed into existing from public.studio_data where source=network and kind=item->>'kind'
       and entity=item->>'entity' and day=(item->>'day')::date;
   if existing>=stamp then continue; end if;
   fresh=fresh||jsonb_build_array(item-'webp');
   if item->>'webp' is not null and item->>'kind'='post' then
     insert into public.social_art values(network,item->>'entity',item->>'webp')
     on conflict(source,entity) do update set webp=excluded.webp;
   end if;
 end loop;
 if fresh='[]'::jsonb then return; end if;
 perform studio_private.ingest(network,stamp,'metricool_mcp',fresh);
 update public.studio_data d set social=x->'social' from jsonb_array_elements(fresh) x
 where d.source=network and d.observed=stamp and d.kind=x->>'kind'
 and d.entity=x->>'entity' and d.day=(x->>'day')::date and d.social is distinct from x->'social';
end $$;

create function studio_private.social_context(since_day date)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'observations',(select jsonb_agg(to_jsonb(d) order by day) from public.studio_data d
 where d.source in ('instagram','tiktok') and provenance='metricool_mcp' and day>=since_day),
 'calendar',(select jsonb_agg(to_jsonb(r)-'request_id') from
 (select distinct on (idea) * from public.social_revisions order by idea,revision desc) r),
 'status',(select jsonb_agg(s) from public.studio_sync s where source in ('instagram','tiktok')))
$$;
revoke all on function studio_private.revise,studio_private.propose,studio_private.collect,studio_private.social_context,public.social_edit from public,anon,authenticated,service_role;
grant execute on function public.social_edit to authenticated;
grant execute on function studio_private.propose,studio_private.collect,studio_private.social_context to social_assistant;
notify pgrst,'reload schema';
commit;
