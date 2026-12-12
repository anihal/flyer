create schema if not exists private;

create table private.referral_invites (
  code uuid primary key default gen_random_uuid(),
  inviter_id uuid not null references public.users(id) on delete cascade,
  flyer_id uuid not null references public.flyers(id) on delete cascade,
  starts_at timestamptz not null,
  unique (inviter_id, flyer_id, starts_at)
);

-- Ordinary Going rows also consume the first transition. Keep their history
-- through cancellation so deleting an RSVP cannot make it eligible again.
create table private.referral_attributions (
  guest_id uuid not null references public.users(id) on delete cascade,
  flyer_id uuid not null references public.flyers(id) on delete cascade,
  starts_at timestamptz not null,
  inviter_id uuid references public.users(id) on delete set null,
  cancelled boolean not null default false,
  primary key (guest_id, flyer_id, starts_at),
  check (guest_id <> inviter_id)
);
create index referral_attributions_inviter_idx on private.referral_attributions(inviter_id);
alter table private.referral_invites enable row level security;
alter table private.referral_attributions enable row level security;
revoke all on private.referral_invites, private.referral_attributions from public, anon, authenticated;

create function private.track_referral_rsvp() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (old.user_id, old.flyer_id, old.status) = (new.user_id, new.flyer_id, new.status) then
    return null;
  end if;
  if tg_op <> 'INSERT' and old.status = 'going' then
    update private.referral_attributions set cancelled = true
    where guest_id = old.user_id and flyer_id = old.flyer_id and not cancelled;
    -- Reseeding can carry Going to a new occurrence. Skip parent cascades.
    insert into private.referral_attributions(guest_id, flyer_id, starts_at, cancelled)
    select u.id, f.id, f.starts_at, true from public.users u cross join public.flyers f
    where u.id = old.user_id and f.id = old.flyer_id
    for key share of u, f
    on conflict do nothing;
  end if;
  if tg_op <> 'DELETE' and new.status = 'going' then
    insert into private.referral_attributions(guest_id, flyer_id, starts_at)
    select new.user_id, f.id, f.starts_at from public.flyers f where f.id = new.flyer_id
    on conflict do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function private.track_referral_rsvp() from public, anon, authenticated;
create trigger track_referral_rsvp after insert or update or delete on public.rsvps
  for each row execute function private.track_referral_rsvp();

insert into private.referral_attributions(guest_id, flyer_id, starts_at)
select r.user_id, r.flyer_id, f.starts_at from public.rsvps r join public.flyers f on f.id = r.flyer_id
where r.status = 'going' on conflict do nothing;

create function public.create_referral(p_flyer_id uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  result uuid;
begin
  if caller is null then return null; end if;
  insert into private.referral_invites(inviter_id, flyer_id, starts_at)
  select caller, f.id, f.starts_at from public.flyers f
  where f.id = p_flyer_id and f.ends_at > clock_timestamp()
  on conflict (inviter_id, flyer_id, starts_at) do update set inviter_id = excluded.inviter_id
  returning code into result;
  return result;
end;
$$;

create function public.accept_referral(p_flyer_id uuid, p_code uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  host uuid;
  occurrence timestamptz;
  expiry timestamptz;
begin
  if caller is null then return 'unavailable'; end if;
  select i.inviter_id, f.starts_at, f.ends_at into host, occurrence, expiry
  from private.referral_invites i join public.flyers f on f.id = i.flyer_id and f.starts_at = i.starts_at
  where i.code = p_code and f.id = p_flyer_id
  for share of f, i;
  if not found or expiry <= clock_timestamp() then return 'unavailable'; end if;
  if host = caller then return 'ineligible'; end if;

  -- The RSVP key serializes competing invitations and direct RSVP writes.
  insert into public.rsvps as r(user_id, flyer_id, status) values (caller, p_flyer_id, 'going')
  on conflict (user_id, flyer_id) do update set status = 'going' where r.status = 'interested';
  if not found then return 'ineligible'; end if;
  update private.referral_attributions set inviter_id = host
  where guest_id = caller and flyer_id = p_flyer_id and starts_at = occurrence
    and inviter_id is null and not cancelled;
  -- Roll back the RSVP too when the first transition was already consumed.
  if not found then raise exception using errcode = 'RF001'; end if;
  if expiry <= clock_timestamp() then raise exception using errcode = 'RF002'; end if;
  return 'accepted';
exception
  when sqlstate 'RF001' then return 'ineligible';
  when sqlstate 'RF002' then return 'unavailable';
end;
$$;

create function public.my_referrals()
returns table(flyer_id uuid, title text, starts_at timestamptz, ends_at timestamptz, guests integer, joined_by_invite boolean)
language sql stable security definer set search_path = ''
as $$
  select f.id, f.title, f.starts_at, f.ends_at,
    (count(*) filter (where a.inviter_id = auth.uid()))::integer, bool_or(a.guest_id = auth.uid())
  from private.referral_attributions a
  join public.flyers f on f.id = a.flyer_id and f.starts_at = a.starts_at
  where not a.cancelled and a.inviter_id is not null and (a.guest_id = auth.uid() or a.inviter_id = auth.uid())
  group by f.id, f.title, f.starts_at, f.ends_at;
$$;

revoke execute on function public.create_referral(uuid), public.accept_referral(uuid, uuid), public.my_referrals()
  from public, anon, authenticated;
grant execute on function public.create_referral(uuid), public.accept_referral(uuid, uuid), public.my_referrals()
  to authenticated;
