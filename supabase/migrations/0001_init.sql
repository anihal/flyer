-- Flyer initial schema. Columns mirror src/lib/types.ts exactly.
--
-- Self-check (each item is true of the SQL below):
-- [x] users(id uuid pk references auth.users on delete cascade, name text check (char_length(name) between 1 and 40), avatar_url text)
-- [x] flyers: id uuid default gen_random_uuid(); checks: vibe in the 9 VIBES, ends_at > starts_at, lat/lng ranges;
--     boosted bool default false; created_by references users on delete set null;
--     source_url text unique plus check ((source = 'web') = (source_url is not null)); indexes on ends_at and starts_at
-- [x] rsvps: pk (user_id, flyer_id); flyer FK on delete cascade; created_at default now()
-- [x] friendships: pk (user_id, friend_id); check (user_id <> friend_id)
-- [x] crawls and crawl_stops: crawl_stops pk (crawl_id, position); both FKs cascade
-- [x] RLS on all 6 tables
--     reads: everyone selects users, flyers, rsvps, crawls, crawl_stops; friendships only by its two users
--     writes (authenticated only): users insert/update where id = auth.uid();
--       flyers insert with created_by = auth.uid() and source = 'user' (and not boosted), update/delete by owner;
--       rsvps and friendships insert/update/delete where user_id = auth.uid();
--       crawls and crawl_stops owner only
-- [x] realtime: alter publication supabase_realtime add table rsvps, flyers, crawl_stops
-- [x] storage: public bucket flyer-images (on conflict do nothing); insert policy for authenticated
--     where (storage.foldername(name))[1] = auth.uid()::text
-- [x] seed-graph trigger: security definer, after insert on users, hardcoded seed_ids = SEED_USER_IDS (src/data/seed.ts);
--     returns new at once for a seed user; befriends only seed users that exist in public.users (on conflict do nothing);
--     copies the demo user's 'going' RSVPs on ended flyers to new.id (on conflict do nothing)

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  avatar_url text
);

create table public.flyers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  vibe text not null check (vibe in ('party', 'music', 'drinks', 'food', 'art', 'popup', 'shopping', 'comedy', 'outdoors')),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  address text,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  image_url text,
  source text not null default 'user' check (source in ('user', 'web')),
  -- A plain UNIQUE, not a partial index: supabase-js onConflict cannot target a partial index (plan Contract: web dedupe).
  source_url text unique,
  created_by uuid references public.users (id) on delete set null,
  boosted boolean not null default false,
  check (ends_at > starts_at),
  check ((source = 'web') = (source_url is not null))
);

-- The app lists active flyers (ends_at > now) and sorts by start; expire-flyers deletes by ends_at.
create index flyers_ends_at_idx on public.flyers (ends_at);
create index flyers_starts_at_idx on public.flyers (starts_at);

create table public.rsvps (
  user_id uuid not null references public.users (id) on delete cascade,
  -- Cascade so expire-flyers deletes never fail on RSVPs.
  flyer_id uuid not null references public.flyers (id) on delete cascade,
  status text not null check (status in ('going', 'interested')),
  created_at timestamptz not null default now(),
  primary key (user_id, flyer_id)
);

-- Seed friendships are stored in both directions (see decisions.md), so nothing here assumes one direction.
-- Expiry cascades and "who is going" lookups go by flyer, which the primary key does not lead with.
create index rsvps_flyer_id_idx on public.rsvps (flyer_id);

create table public.friendships (
  user_id uuid not null references public.users (id) on delete cascade,
  friend_id uuid not null references public.users (id) on delete cascade,
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table public.crawls (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_by uuid references public.users (id) on delete set null
);

-- "position" instead of "order", because ORDER is a reserved word.
create table public.crawl_stops (
  crawl_id uuid not null references public.crawls (id) on delete cascade,
  flyer_id uuid not null references public.flyers (id) on delete cascade,
  position integer not null,
  eta timestamptz,
  primary key (crawl_id, position)
);

create index crawl_stops_flyer_id_idx on public.crawl_stops (flyer_id);

-- Row level security ---------------------------------------------------------

alter table public.users enable row level security;
alter table public.flyers enable row level security;
alter table public.rsvps enable row level security;
alter table public.friendships enable row level security;
alter table public.crawls enable row level security;
alter table public.crawl_stops enable row level security;

create policy users_select on public.users for select using (true);
create policy users_insert on public.users for insert to authenticated with check (id = auth.uid());
create policy users_update on public.users for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy flyers_select on public.flyers for select using (true);
-- Web flyers come only from the service-role ingest function, which bypasses RLS.
-- boosted marks a Bilt Drop, so only the service role may set it.
create policy flyers_insert on public.flyers for insert to authenticated
  with check (created_by = auth.uid() and source = 'user' and not boosted);
create policy flyers_update on public.flyers for update to authenticated
  using (created_by = auth.uid()) with check (created_by = auth.uid() and source = 'user' and not boosted);
create policy flyers_delete on public.flyers for delete to authenticated using (created_by = auth.uid());

create policy rsvps_select on public.rsvps for select using (true);
create policy rsvps_insert on public.rsvps for insert to authenticated with check (user_id = auth.uid());
create policy rsvps_update on public.rsvps for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rsvps_delete on public.rsvps for delete to authenticated using (user_id = auth.uid());

create policy friendships_select on public.friendships for select using (auth.uid() in (user_id, friend_id));
create policy friendships_insert on public.friendships for insert to authenticated with check (user_id = auth.uid());
create policy friendships_update on public.friendships for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy friendships_delete on public.friendships for delete to authenticated using (user_id = auth.uid());

create policy crawls_select on public.crawls for select using (true);
create policy crawls_insert on public.crawls for insert to authenticated with check (created_by = auth.uid());
create policy crawls_update on public.crawls for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
create policy crawls_delete on public.crawls for delete to authenticated using (created_by = auth.uid());

create policy crawl_stops_select on public.crawl_stops for select using (true);
create policy crawl_stops_insert on public.crawl_stops for insert to authenticated
  with check (exists (select 1 from public.crawls c where c.id = crawl_id and c.created_by = auth.uid()));
create policy crawl_stops_update on public.crawl_stops for update to authenticated
  using (exists (select 1 from public.crawls c where c.id = crawl_id and c.created_by = auth.uid()))
  with check (exists (select 1 from public.crawls c where c.id = crawl_id and c.created_by = auth.uid()));
create policy crawl_stops_delete on public.crawl_stops for delete to authenticated
  using (exists (select 1 from public.crawls c where c.id = crawl_id and c.created_by = auth.uid()));

-- Realtime -------------------------------------------------------------------

-- "Friends going" and new flyers update live; crawl stops change when a crawl is edited.
alter publication supabase_realtime add table public.rsvps, public.flyers, public.crawl_stops;

-- Storage --------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('flyer-images', 'flyer-images', true)
on conflict (id) do nothing;

-- Each user uploads only into a folder named by their own id.
create policy flyer_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'flyer-images' and (storage.foldername(name))[1] = auth.uid()::text);

-- Seed social graph ----------------------------------------------------------

-- A fresh anonymous visitor on the deployed demo gets the demo user's friends and past nights,
-- so the map shows friends going and a 3-night streak. Approved by the user on 2026-12-11.
create function public.befriend_seed_users() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Must match SEED_USER_IDS in src/data/seed.ts. The first id is the demo user (DEMO_ME_ID).
  seed_ids constant uuid[] := array[
    '00000000-0000-4000-8000-010000000001',
    '00000000-0000-4000-8000-010000000002',
    '00000000-0000-4000-8000-010000000003',
    '00000000-0000-4000-8000-010000000004',
    '00000000-0000-4000-8000-010000000005',
    '00000000-0000-4000-8000-010000000006',
    '00000000-0000-4000-8000-010000000007',
    '00000000-0000-4000-8000-010000000008'
  ]::uuid[];
  demo_id constant uuid := '00000000-0000-4000-8000-010000000001';
begin
  -- Seeding inserts seed users one by one; befriending them here would violate user_id <> friend_id.
  if new.id = any(seed_ids) then
    return new;
  end if;

  -- Only seed users that already exist and are the demo user's friends, so this matches the local
  -- demo and never fails an FK before or during seeding.
  insert into public.friendships (user_id, friend_id)
  select new.id, u.id from public.users u where u.id = any(seed_ids) and u.id in (select friend_id from public.friendships where user_id = demo_id)
  on conflict do nothing;
  insert into public.friendships (user_id, friend_id)
  select u.id, new.id from public.users u where u.id = any(seed_ids) and u.id in (select friend_id from public.friendships where user_id = demo_id)
  on conflict do nothing;

  -- Ended flyers only: they carry the past nights that make the streak, and stay 7 days before expiry.
  insert into public.rsvps (user_id, flyer_id, status, created_at)
  select new.id, r.flyer_id, 'going', r.created_at
  from public.rsvps r
  join public.flyers f on f.id = r.flyer_id
  where r.user_id = demo_id and r.status = 'going' and f.ends_at <= now()
  on conflict do nothing;

  return new;
end;
$$;

create trigger users_befriend_seed
after insert on public.users
for each row execute function public.befriend_seed_users();
