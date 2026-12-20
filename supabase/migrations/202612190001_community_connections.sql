-- Local candidate. Only trusted administrators may enroll verified US adult
-- pilot members. Removing eligibility also withdraws all social access.
begin;
create schema community_private;
revoke all on schema community_private from public, anon, authenticated;

create table community_private.settings (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into community_private.settings default values;

create table community_private.pilot (
  member uuid primary key references auth.users(id) on delete cascade,
  verified_us_adult_at timestamptz not null
);
create table community_private.identity (
  member uuid primary key references community_private.pilot on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (length(btrim(display_name)) between 1 and 50),
  opted_in_at timestamptz not null default now()
);
create table community_private.connection (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references community_private.identity on delete cascade,
  recipient uuid not null references community_private.identity on delete cascade,
  accepted boolean not null default false,
  check (sender <> recipient)
);
create unique index one_connection_per_pair on community_private.connection
  (least(sender,recipient), greatest(sender,recipient));
create index connection_inbox on community_private.connection(recipient);
create index connection_outbox on community_private.connection(sender);

-- A QR encodes the same private token as a link. Store only the digest.
create table community_private.invitation (
  host uuid primary key references community_private.identity on delete cascade,
  digest bytea unique not null,
  expires_at timestamptz not null default (now() + interval '48 hours')
);
alter table community_private.settings enable row level security;
alter table community_private.pilot enable row level security;
alter table community_private.identity enable row level security;
alter table community_private.connection enable row level security;
alter table community_private.invitation enable row level security;
revoke all on all tables in schema community_private from public, anon, authenticated;

-- Private tables have no direct client policies. Only the scoped operations
-- below can access them. Never return auth identifiers or private workout data.
create function community_private.connections(
  expected_member uuid, action text, value text, display_name text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  peer uuid;
  token text;
  result jsonb;
  normalized text := lower(regexp_replace(btrim(value), '^@', ''));
begin
  if me is null or me is distinct from expected_member or
     not exists (select from community_private.pilot where member = me) then
    raise exception 'Pilot access required';
  end if;
  -- Keep opt-out available during an operational pause.
  if action = 'withdraw' then
    delete from community_private.identity where member = me;
    return 'true';
  end if;
  if not exists (select from community_private.settings where enabled) then
    raise exception 'Community paused';
  end if;
  if action = 'status' then
    select jsonb_build_object('handle',i.handle,'name',i.display_name)
      into result from community_private.identity i where i.member = me;
    return result;
  end if;
  if action = 'opt_in' then
    insert into community_private.identity(member,handle,display_name)
      values(me,normalized,btrim(display_name));
    return 'true';
  end if;
  perform from community_private.identity where member = me for key share;
  if not found then raise exception 'Opt in required'; end if;

  if action = 'lookup' then
    select jsonb_build_object('handle',i.handle,'name',i.display_name) into result
      from community_private.identity i where i.handle = normalized and i.member <> me;
    return result;
  elsif action = 'list' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id',c.id, 'name',i.display_name, 'handle',i.handle,
      'state',case when c.accepted then 'friends' when c.sender = me then 'requested' else 'incoming' end
    ) order by i.handle),'[]'::jsonb) into result
    from community_private.connection c join community_private.identity i
      on i.member = case when c.sender = me then c.recipient else c.sender end
    where me in (c.sender,c.recipient);
    return result;
  elsif action = 'request' then
    select member into peer from community_private.identity where handle = normalized and member <> me;
    if not found then raise exception 'Unavailable'; end if;
    insert into community_private.connection(sender,recipient) values(me,peer)
      on conflict do nothing;
    if not found then raise exception 'Unavailable'; end if;
  elsif action = 'issue' then
    token := gen_random_uuid()::text;
    insert into community_private.invitation(host,digest)
      values(me,sha256(convert_to(token,'UTF8')))
      on conflict (host) do update set digest=excluded.digest,expires_at=excluded.expires_at;
    return to_jsonb(token);
  elsif action = 'revoke' then
    delete from community_private.invitation where host=me and (value is null or digest=sha256(convert_to(value,'UTF8')));
  elsif action = 'preview' then
    select jsonb_build_object('handle',i.handle,'name',i.display_name) into result
      from community_private.invitation t join community_private.identity i on i.member=t.host
      where t.digest=sha256(convert_to(value,'UTF8')) and t.host <> me and t.expires_at > clock_timestamp()
        and not exists (
          select from community_private.connection c
          where least(c.sender,c.recipient)=least(me,t.host)
            and greatest(c.sender,c.recipient)=greatest(me,t.host)
        );
    return result;
  elsif action = 'redeem' then
    -- Atomic consumption. Even a forwarded link requires host acceptance.
    delete from community_private.invitation where digest=sha256(convert_to(value,'UTF8'))
      and host <> me and expires_at > clock_timestamp() returning host into peer;
    if not found then raise exception 'Unavailable'; end if;
    insert into community_private.connection(sender,recipient) values(me,peer)
      on conflict do nothing;
    if not found then raise exception 'Unavailable'; end if;
  elsif action = 'accept' then
    update community_private.connection set accepted=true
      where id=value::uuid and recipient=me and not accepted;
    if not found then raise exception 'Unavailable'; end if;
  elsif action in ('decline','cancel','remove') then
    delete from community_private.connection where id=value::uuid and (
      (action='decline' and recipient=me and not accepted) or
      (action='cancel' and sender=me and not accepted) or
      (action='remove' and accepted and me in (sender,recipient)));
    if not found then raise exception 'Unavailable'; end if;
  else
    raise exception 'Unsupported operation';
  end if;
  return 'true';
end $$;
-- Keep the privileged function outside the Data API's exposed schemas. The
-- public invoker wrapper preserves the caller's identity and grants no table access.
revoke all on function community_private.connections(uuid,text,text,text) from public,anon,authenticated;
grant usage on schema community_private to authenticated;
grant execute on function community_private.connections(uuid,text,text,text) to authenticated;
create function public.community_connections(
  expected_member uuid, action text, value text default null, display_name text default null
) returns jsonb language sql security invoker set search_path = '' as $$
  select community_private.connections(expected_member,action,value,display_name);
$$;
revoke all on function public.community_connections(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.community_connections(uuid,text,text,text) to authenticated;
commit;
