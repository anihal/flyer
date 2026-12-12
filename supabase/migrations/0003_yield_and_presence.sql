-- S6 waves W and X: merchant Flash Drop capacity, seat holds and verified presence.
-- Writes go only through service_role functions. Browsers read inventory and presence.
-- Ask the user before applying this file to any shared database.

create table public.drop_inventory (
  flyer_id uuid primary key references public.flyers(id) on delete cascade,
  capacity integer not null check (capacity > 0 and capacity <= 500),
  claimed_count integer not null default 0 check (claimed_count >= 0),
  reserved_count integer not null default 0 check (reserved_count >= 0),
  unit_price_cents integer not null default 100 check (unit_price_cents > 0),
  perk_label text not null check (char_length(perk_label) between 1 and 80),
  merchant_name text not null check (char_length(merchant_name) between 1 and 60),
  external_trigger_id text unique,
  check (claimed_count + reserved_count <= capacity)
);

create table private.drop_holds (
  id uuid primary key default gen_random_uuid(),
  flyer_id uuid not null references public.drop_inventory(flyer_id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  bilt_session_id text unique,
  expires_at timestamptz not null,
  status text not null default 'held' check (status in ('held', 'completed', 'released', 'reversed'))
);
-- One active hold per person and drop.
create unique index drop_holds_one_active on private.drop_holds(flyer_id, user_id) where status = 'held';

create table public.presence_proofs (
  user_id uuid not null references public.users(id) on delete cascade,
  flyer_id uuid not null references public.flyers(id) on delete cascade,
  method text not null check (method in ('checkout', 'pos_spend', 'lyft', 'venue_code')),
  external_ref text not null unique,
  verified_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, flyer_id)
);

-- Opt-in Neighborhood Link: a SHA-256 alias, never a card number or member token.
create table private.neighborhood_links (
  user_id uuid primary key references public.users(id) on delete cascade,
  alias_hash text not null unique check (alias_hash ~ '^[0-9a-f]{64}$')
);

alter table public.drop_inventory enable row level security;
alter table private.drop_holds enable row level security;
alter table public.presence_proofs enable row level security;
alter table private.neighborhood_links enable row level security;
revoke all on public.drop_inventory, public.presence_proofs from public, anon, authenticated;
revoke all on private.drop_holds, private.neighborhood_links from public, anon, authenticated;
grant select on public.drop_inventory to anon, authenticated;
-- Presence says who is physically where, so only signed-in app users can read it.
grant select (user_id, flyer_id, method, verified_at, revoked_at) on public.presence_proofs to authenticated;
grant select, insert, update, delete on public.drop_inventory, public.presence_proofs to service_role;
create policy read_drop_inventory on public.drop_inventory for select to anon, authenticated using (true);
create policy read_presence on public.presence_proofs for select to authenticated using (true);
alter publication supabase_realtime add table public.drop_inventory, public.presence_proofs;

-- Releases expired holds. Callers lock the inventory row first when they need a fresh count.
create function private.reap_drop_holds(p_flyer_id uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  n integer := 0;
  r record;
begin
  for r in
    update private.drop_holds set status = 'released'
    where status = 'held' and expires_at <= clock_timestamp() and (p_flyer_id is null or flyer_id = p_flyer_id)
    returning flyer_id
  loop
    update public.drop_inventory set reserved_count = greatest(reserved_count - 1, 0) where flyer_id = r.flyer_id;
    n := n + 1;
  end loop;
  return n;
end;
$$;

create function public.reap_drop_holds() returns integer
language sql security definer set search_path = ''
as $$ select private.reap_drop_holds(null) $$;

create function public.drop_has_inventory(p_flyer_id uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.drop_inventory where flyer_id = p_flyer_id) $$;

-- Returns the hold ID, or null when sold out, ended or missing.
create function public.reserve_drop_seat(p_flyer_id uuid, p_user_id uuid) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  inv public.drop_inventory;
  hold uuid;
begin
  select * into inv from public.drop_inventory where flyer_id = p_flyer_id for update;
  if not found then return null; end if;
  if not exists (select 1 from public.flyers where id = p_flyer_id and ends_at > clock_timestamp()) then return null; end if;
  perform private.reap_drop_holds(p_flyer_id);
  -- A repeat tap replaces the person's live hold, so one person never holds two seats.
  -- An older session that is paid anyway still commits through the released path.
  update private.drop_holds set status = 'released'
  where flyer_id = p_flyer_id and user_id = p_user_id and status = 'held';
  if found then
    update public.drop_inventory set reserved_count = greatest(reserved_count - 1, 0) where flyer_id = p_flyer_id;
  end if;
  select * into inv from public.drop_inventory where flyer_id = p_flyer_id;
  if inv.claimed_count + inv.reserved_count >= inv.capacity then return null; end if;
  if exists (select 1 from private.drop_holds where flyer_id = p_flyer_id and user_id = p_user_id and status = 'completed') then
    return null;
  end if;
  insert into private.drop_holds(flyer_id, user_id, expires_at)
  values (p_flyer_id, p_user_id, clock_timestamp() + interval '3 minutes') returning id into hold;
  update public.drop_inventory set reserved_count = reserved_count + 1 where flyer_id = p_flyer_id;
  return hold;
end;
$$;

create function public.attach_drop_session(p_hold_id uuid, p_session_id text) returns boolean
language sql security definer set search_path = ''
as $$
  with u as (
    update private.drop_holds set bilt_session_id = p_session_id where id = p_hold_id and status = 'held' returning 1
  ) select exists (select 1 from u)
$$;

create function private.finish_hold(p_hold private.drop_holds, p_status text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update private.drop_holds set status = p_status where id = p_hold.id;
  update public.drop_inventory set reserved_count = greatest(reserved_count - 1, 0) where flyer_id = p_hold.flyer_id;
end;
$$;

create function public.release_drop_hold(p_hold_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  h private.drop_holds;
begin
  select d.* into h from private.drop_holds d where d.id = p_hold_id;
  if not found then return false; end if;
  perform 1 from public.drop_inventory where flyer_id = h.flyer_id for update;
  select d.* into h from private.drop_holds d where d.id = p_hold_id and d.status = 'held';
  if not found then return false; end if;
  perform private.finish_hold(h, 'released');
  return true;
end;
$$;

create function public.release_drop_seat(p_session_id text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  hold uuid;
begin
  select id into hold from private.drop_holds where bilt_session_id = p_session_id;
  return hold is not null and public.release_drop_hold(hold);
end;
$$;

-- Idempotent: the redirect check and the webhook can both call it.
-- An expired hold still commits when the seat is free, because payment already happened.
create function public.commit_drop_seat(p_session_id text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  h private.drop_holds;
  inv public.drop_inventory;
begin
  select d.* into h from private.drop_holds d where d.bilt_session_id = p_session_id;
  if not found then return 'unknown'; end if;
  select * into inv from public.drop_inventory where flyer_id = h.flyer_id for update;
  select d.* into h from private.drop_holds d where d.id = h.id;
  if h.status = 'completed' then return 'completed'; end if;
  if h.status = 'reversed' then return 'reversed'; end if;
  if h.status = 'released' then
    -- A newer hold by the same person gives its seat to this paid session.
    update private.drop_holds set status = 'released'
    where flyer_id = h.flyer_id and user_id = h.user_id and status = 'held';
    if found then
      update public.drop_inventory set reserved_count = greatest(reserved_count - 1, 0) where flyer_id = h.flyer_id;
      select * into inv from public.drop_inventory where flyer_id = h.flyer_id;
    end if;
    if inv.claimed_count + inv.reserved_count >= inv.capacity then return 'oversold'; end if;
    update public.drop_inventory set reserved_count = reserved_count + 1 where flyer_id = h.flyer_id;
  end if;
  update private.drop_holds set status = 'completed' where id = h.id;
  update public.drop_inventory set reserved_count = reserved_count - 1, claimed_count = claimed_count + 1 where flyer_id = h.flyer_id;
  insert into public.rsvps as r(user_id, flyer_id, status) values (h.user_id, h.flyer_id, 'going')
  on conflict (user_id, flyer_id) do update set status = 'going' where r.status <> 'going';
  insert into public.presence_proofs(user_id, flyer_id, method, external_ref)
  values (h.user_id, h.flyer_id, 'checkout', 'checkout:' || p_session_id)
  on conflict do nothing;
  return 'completed';
end;
$$;

create function public.reverse_drop_seat(p_session_id text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  h private.drop_holds;
begin
  select d.* into h from private.drop_holds d where d.bilt_session_id = p_session_id;
  if not found then return false; end if;
  perform 1 from public.drop_inventory where flyer_id = h.flyer_id for update;
  update private.drop_holds set status = 'reversed' where id = h.id and status = 'completed';
  if not found then return false; end if;
  update public.drop_inventory set claimed_count = greatest(claimed_count - 1, 0) where flyer_id = h.flyer_id;
  update public.presence_proofs set revoked_at = clock_timestamp()
  where external_ref = 'checkout:' || p_session_id and revoked_at is null;
  return true;
end;
$$;

-- Server-verified presence (venue code, demo POS or ride arrival). Idempotent on external_ref.
create function public.record_presence(p_user_id uuid, p_flyer_id uuid, p_method text, p_external_ref text) returns text
language plpgsql security definer set search_path = ''
as $$
begin
  if p_method not in ('pos_spend', 'lyft', 'venue_code') then return 'invalid'; end if;
  if exists (select 1 from public.presence_proofs where external_ref = p_external_ref) then return 'duplicate'; end if;
  if not exists (select 1 from public.flyers where id = p_flyer_id
                 and clock_timestamp() between starts_at - interval '30 minutes' and ends_at + interval '60 minutes') then
    return 'out_of_window';
  end if;
  insert into public.presence_proofs(user_id, flyer_id, method, external_ref)
  values (p_user_id, p_flyer_id, p_method, p_external_ref)
  on conflict (user_id, flyer_id) do update set method = excluded.method, external_ref = excluded.external_ref,
    verified_at = clock_timestamp(), revoked_at = null
  where public.presence_proofs.revoked_at is not null;
  return 'verified';
end;
$$;

create function public.user_for_alias(p_alias_hash text) returns uuid
language sql stable security definer set search_path = ''
as $$ select user_id from private.neighborhood_links where alias_hash = p_alias_hash $$;

-- The browser opts in with its own alias. Server webhooks resolve it with user_for_alias.
create function public.link_neighborhood(p_alias_hash text) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_alias_hash !~ '^[0-9a-f]{64}$' then return false; end if;
  insert into private.neighborhood_links(user_id, alias_hash) values (auth.uid(), p_alias_hash)
  on conflict (user_id) do update set alias_hash = excluded.alias_hash;
  return true;
exception when unique_violation then return false;
end;
$$;

-- Partner Console and demo yield events. Same trigger ID updates the same drop.
create function public.upsert_merchant_drop(
  p_trigger_id text, p_title text, p_description text, p_vibe text, p_lat double precision, p_lng double precision,
  p_address text, p_starts_at timestamptz, p_ends_at timestamptz, p_capacity integer, p_perk_label text, p_merchant_name text
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  fid uuid;
begin
  select flyer_id into fid from public.drop_inventory where external_trigger_id = p_trigger_id for update;
  if found then
    update public.flyers set title = p_title, description = p_description, vibe = p_vibe, lat = p_lat, lng = p_lng,
      address = p_address, starts_at = p_starts_at, ends_at = p_ends_at, boosted = true where id = fid;
    -- Never shrink below seats already taken.
    update public.drop_inventory set capacity = greatest(p_capacity, claimed_count + reserved_count),
      perk_label = p_perk_label, merchant_name = p_merchant_name where flyer_id = fid;
    return fid;
  end if;
  insert into public.flyers(title, description, vibe, lat, lng, address, starts_at, ends_at, source, boosted)
  values (p_title, p_description, p_vibe, p_lat, p_lng, p_address, p_starts_at, p_ends_at, 'user', true)
  returning id into fid;
  insert into public.drop_inventory(flyer_id, capacity, perk_label, merchant_name, external_trigger_id)
  values (fid, p_capacity, p_perk_label, p_merchant_name, p_trigger_id);
  return fid;
end;
$$;

-- Verified guests per hosted occurrence, for the settled half of the demo wallet.
create function public.my_referral_presence()
returns table(flyer_id uuid, starts_at timestamptz, verified_guests integer)
language sql stable security definer set search_path = ''
as $$
  select a.flyer_id, a.starts_at, count(*)::integer
  from private.referral_attributions a
  join public.presence_proofs p on p.user_id = a.guest_id and p.flyer_id = a.flyer_id and p.revoked_at is null
  where a.inviter_id = auth.uid() and not a.cancelled
  group by a.flyer_id, a.starts_at;
$$;

revoke execute on function public.drop_has_inventory(uuid), public.my_referral_presence(), private.reap_drop_holds(uuid), private.finish_hold(private.drop_holds, text),
  public.reap_drop_holds(), public.reserve_drop_seat(uuid, uuid), public.attach_drop_session(uuid, text),
  public.release_drop_hold(uuid), public.release_drop_seat(text), public.commit_drop_seat(text),
  public.reverse_drop_seat(text), public.record_presence(uuid, uuid, text, text), public.user_for_alias(text),
  public.link_neighborhood(text), public.upsert_merchant_drop(text, text, text, text, double precision, double precision, text, timestamptz, timestamptz, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.drop_has_inventory(uuid), public.reap_drop_holds(), public.reserve_drop_seat(uuid, uuid), public.attach_drop_session(uuid, text),
  public.release_drop_hold(uuid), public.release_drop_seat(text), public.commit_drop_seat(text),
  public.reverse_drop_seat(text), public.record_presence(uuid, uuid, text, text), public.user_for_alias(text),
  public.upsert_merchant_drop(text, text, text, text, double precision, double precision, text, timestamptz, timestamptz, integer, text, text)
  to service_role;
grant execute on function public.link_neighborhood(text), public.my_referral_presence() to authenticated;
