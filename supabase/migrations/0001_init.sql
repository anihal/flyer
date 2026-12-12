-- Self-check
-- [x] users cascade from auth.users and accept names of 1–40 characters and optional avatar URLs.
-- [x] flyers generate UUIDs, validate nine vibes, coordinates and times, and index both timestamps.
-- [x] Only web flyers have a source URL. URLs are unique. Deleted owners become null. Boosts default off.
-- [x] rsvps default to now(), are unique per user and flyer, and cascade on flyer expiry.
-- [x] friendships have a directed pair key and reject self-links.
-- [x] crawl_stops use (crawl_id, position) as the key and cascade from both crawls and flyers.
-- [x] All six tables use RLS. Friends see their own links. Other reads are public.
-- [x] Signed-in users manage their profile, user flyers, RSVPs, outgoing links, crawls and stops.
-- [x] Realtime publishes rsvps, flyers and crawl_stops.
-- [x] The public flyer-images bucket accepts uploads only under the signed-in user's ID.
-- [x] After profile creation, a definer trigger skips seed users, links existing seeds and
--     copies only the demo user's past going RSVPs. Both inserts ignore conflicts.

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  avatar_url text
);

create table public.flyers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  vibe text not null check (vibe in (
    'party', 'music', 'drinks', 'food', 'art', 'popup', 'shopping', 'comedy', 'outdoors'
  )),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  address text,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  image_url text,
  source text not null check (source in ('user', 'web')),
  -- PostgREST needs an unconditional unique key for onConflict: 'source_url'.
  source_url text unique,
  created_by uuid references public.users(id) on delete set null,
  boosted boolean not null default false,
  check ((source = 'web') = (source_url is not null))
);

create index flyers_ends_at_idx on public.flyers (ends_at);
create index flyers_starts_at_idx on public.flyers (starts_at);

create table public.rsvps (
  user_id uuid references public.users(id) on delete cascade,
  flyer_id uuid references public.flyers(id) on delete cascade,
  status text not null check (status in ('going', 'interested')),
  created_at timestamptz not null default now(),
  primary key (user_id, flyer_id)
);

create table public.friendships (
  user_id uuid references public.users(id) on delete cascade,
  friend_id uuid references public.users(id) on delete cascade,
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

create table public.crawls (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_by uuid references public.users(id) on delete set null
);

create table public.crawl_stops (
  crawl_id uuid references public.crawls(id) on delete cascade,
  flyer_id uuid not null references public.flyers(id) on delete cascade,
  position integer,
  eta timestamptz,
  primary key (crawl_id, position)
);

alter table public.users enable row level security;
alter table public.flyers enable row level security;
alter table public.rsvps enable row level security;
alter table public.friendships enable row level security;
alter table public.crawls enable row level security;
alter table public.crawl_stops enable row level security;

-- Replace project defaults because RLS alone cannot restrict column updates or TRUNCATE.
revoke all on public.users, public.flyers, public.rsvps, public.friendships,
  public.crawls, public.crawl_stops from public, anon, authenticated;
grant select, insert, update, delete on public.users, public.flyers, public.rsvps,
  public.friendships, public.crawls, public.crawl_stops to service_role;
grant select on public.users, public.flyers, public.rsvps, public.crawls, public.crawl_stops
  to anon, authenticated;
grant insert, update on public.users to authenticated;
grant insert, delete, update (title, description, vibe, lat, lng, address, starts_at, ends_at, image_url)
  on public.flyers to authenticated;
grant insert, update, delete on public.rsvps, public.crawls, public.crawl_stops to authenticated;
grant select, insert, update, delete on public.friendships to authenticated;

create policy read_users on public.users for select using (true);
create policy create_profile on public.users for insert to authenticated
  with check (id = (select auth.uid()));
create policy edit_profile on public.users for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy read_flyers on public.flyers for select using (true);
create policy post_flyer on public.flyers for insert to authenticated
  with check (created_by = (select auth.uid()) and source = 'user' and not boosted);
create policy edit_flyer on public.flyers for update to authenticated
  using (created_by = (select auth.uid()) and source = 'user')
  with check (created_by = (select auth.uid()) and source = 'user');
create policy delete_flyer on public.flyers for delete to authenticated
  using (created_by = (select auth.uid()) and source = 'user');

create policy read_rsvps on public.rsvps for select using (true);
create policy manage_rsvps on public.rsvps for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy read_friendships on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_id, friend_id));
create policy manage_friendships on public.friendships for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy read_crawls on public.crawls for select using (true);
create policy manage_crawls on public.crawls for all to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));

create policy read_stops on public.crawl_stops for select using (true);
-- FOR ALL reuses USING for the new row, so moving a stop requires owning both crawls.
create policy manage_stops on public.crawl_stops for all to authenticated
  using (exists (
    select 1 from public.crawls
    where id = crawl_stops.crawl_id and created_by = (select auth.uid())
  ));

alter publication supabase_realtime add table public.rsvps, public.flyers, public.crawl_stops;

insert into storage.buckets (id, name, public)
values ('flyer-images', 'flyer-images', true)
on conflict do nothing;

create policy upload_flyer_image on storage.objects for insert to authenticated
  with check (bucket_id = 'flyer-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function public.add_demo_friends_and_rsvps()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Match SEED_USER_IDS in src/data/seed.ts. The first ID is DEMO_ME_ID.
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
begin
  -- Seed profiles would otherwise try to befriend themselves.
  if new.id = any(seed_ids) then
    return new;
  end if;

  -- Visitors can sign in before the seed has finished loading.
  insert into public.friendships (user_id, friend_id)
  select new.id, id from public.users where id = any(seed_ids)
  on conflict do nothing;

  insert into public.rsvps (user_id, flyer_id, status, created_at)
  select new.id, r.flyer_id, r.status, r.created_at
  from public.rsvps r join public.flyers f on f.id = r.flyer_id
  where r.user_id = seed_ids[1] and r.status = 'going' and f.ends_at <= now()
  on conflict do nothing;

  return new;
end;
$$;

revoke execute on function public.add_demo_friends_and_rsvps() from public, anon, authenticated;

create trigger add_demo_graph after insert on public.users
  for each row execute function public.add_demo_friends_and_rsvps();
