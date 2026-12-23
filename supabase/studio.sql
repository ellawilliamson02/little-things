-- Apply once after the planner schema. No memberships or logins provisioned.
begin;
create schema studio_private;
revoke all on schema studio_private from public,anon,authenticated;
create table public.studio_members (
  user_id uuid primary key references auth.users on delete cascade
);
create table public.studio_data (
  source text not null check(source in ('instagram','tiktok','tally','stripe')),
  kind text not null,
  entity text not null check(length(entity) between 1 and 160),
  day date not null,
  observed timestamptz not null,
  provenance text not null check(provenance in ('metricool_mcp','tally_mcp','stripe_api','tally_api')),
  title varchar(240), url text, published date, format text,
  views bigint, reach bigint, likes bigint, comments bigint, shares bigint,
  saves bigint, follows bigint, followers bigint, gained bigint, lost bigint, visits bigint,
  starts bigint, completed bigint, orders bigint, gross bigint, refunds bigint,
  currency text, mode text,
  primary key(source,kind,entity,day),
  check(day <= (observed at time zone 'America/Los_Angeles')::date),
  check(least(views,reach,likes,comments,shares,saves,follows,followers,gained,lost,visits,
              starts,completed,orders,gross,refunds)>=0),
  check((source in ('instagram','tiktok') and provenance='metricool_mcp' and
    (kind='account' or (kind='post' and published is not null and published<=day
      and url is not null and url ~ '^https://(www[.])?(instagram[.]com|tiktok[.]com)/'
      and format is not null and day=(observed at time zone 'America/Los_Angeles')::date)))
    or (source='tally' and provenance in ('tally_api','tally_mcp') and title is not null and
         ((kind='form' and completed is not null and day=(observed at time zone 'America/Los_Angeles')::date)
          or (kind='signups' and completed is not null)))
    or (source='stripe' and provenance='stripe_api' and kind='sales' and
        currency is not null and currency ~ '^[A-Z]{3}$' and mode is not null and
        mode in ('payment','subscription') and orders is not null and gross is not null))
);
create table public.studio_sync (
  source text primary key check(source in ('instagram','tiktok','tally','stripe')),
  attempted timestamptz not null, succeeded timestamptz,
  issue text check(issue in ('authorization','rate limit','incomplete','source unavailable','invalid data'))
);
alter table public.studio_members enable row level security;
alter table public.studio_sync enable row level security;
alter table public.studio_data enable row level security;
revoke all on public.studio_members,public.studio_data,public.studio_sync from public,anon,authenticated;
grant select on public.studio_members,public.studio_data,public.studio_sync to authenticated;
create policy self on public.studio_members for select to authenticated
 using (user_id=(select auth.uid()) and (select public.planner_owner()));
create policy members on public.studio_data for select to authenticated
 using (exists(select from public.studio_members));
create policy members on public.studio_sync for select to authenticated
 using (exists(select from public.studio_members));

create role studio_writer nologin;
grant usage on schema studio_private to studio_writer;
create function studio_private.ingest(src text, stamp timestamptz, via text, observations jsonb, failure text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if stamp > clock_timestamp()+interval '5 minutes' then raise exception 'Future observation'; end if;
 if failure is null then
   if jsonb_array_length(observations) is not distinct from 0 or observations is null then
     raise exception 'Missing observations';
   end if;
   -- Full rows only. Unknown fields are never persisted.
   insert into public.studio_data
   select (jsonb_populate_record(null::public.studio_data,
       value || jsonb_build_object('source',src,'observed',stamp,'provenance',via))).*
   from jsonb_array_elements(observations)
   on conflict(source,kind,entity,day) do update set
    (observed,provenance,title,url,published,format,views,reach,likes,comments,shares,saves,
     follows,followers,gained,lost,visits,starts,completed,orders,gross,refunds,currency,mode)=
    (excluded.observed,excluded.provenance,excluded.title,excluded.url,excluded.published,
     excluded.format,excluded.views,excluded.reach,excluded.likes,excluded.comments,
     excluded.shares,excluded.saves,excluded.follows,excluded.followers,excluded.gained,
     excluded.lost,excluded.visits,excluded.starts,excluded.completed,excluded.orders,
     excluded.gross,excluded.refunds,excluded.currency,excluded.mode)
    where excluded.observed > studio_data.observed;
 end if;
 insert into public.studio_sync values(src,stamp,case when failure is null then stamp end,failure)
 on conflict(source) do update set attempted=excluded.attempted,
   succeeded=coalesce(excluded.succeeded,studio_sync.succeeded),issue=excluded.issue
 where excluded.attempted>=studio_sync.attempted;
end $$;
revoke all on function studio_private.ingest from public,anon,authenticated;
grant execute on function studio_private.ingest to studio_writer;
commit;
