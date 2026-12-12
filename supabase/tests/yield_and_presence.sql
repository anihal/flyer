-- Disposable database only. Run after 0001–0003. The concurrent seat check runs
-- separately: ten sessions call reserve_drop_seat on a capacity-2 drop at once.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users(id) select md5('s6-user-' || i)::uuid from generate_series(1, 4) i;
insert into public.users(id, name) select md5('s6-user-' || i)::uuid, 'S6 ' || i from generate_series(1, 4) i;
insert into public.flyers(id, title, vibe, lat, lng, starts_at, ends_at, source, boosted)
values (md5('s6-drop')::uuid, 'Drop', 'food', 40, -74, now() - interval '10 minutes', now() + interval '2 hours', 'user', true),
       (md5('s6-old')::uuid, 'Old', 'food', 40, -74, now() - interval '5 hours', now() - interval '3 hours', 'user', false);
insert into public.drop_inventory(flyer_id, capacity, perk_label, merchant_name)
values (md5('s6-drop')::uuid, 2, 'Free dessert', 'Test Kitchen');

set local role anon;
do $$
begin
  begin
    perform public.reserve_drop_seat(md5('s6-drop')::uuid, md5('s6-user-1')::uuid);
    raise exception 'anon could reserve';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.drop_inventory(flyer_id, capacity, perk_label, merchant_name) values (md5('s6-old')::uuid, 1, 'x', 'y');
    raise exception 'anon could write inventory';
  exception when insufficient_privilege then null;
  end;
  begin
    perform user_id from public.presence_proofs;
    raise exception 'anon could read presence';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.drop_inventory) = 1, 'anon reads inventory';
end $$;

set local role authenticated;
do $$
begin
  begin
    perform public.commit_drop_seat('s');
    raise exception 'authenticated could commit';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.drop_inventory set claimed_count = 0;
    raise exception 'authenticated could edit inventory';
  exception when insufficient_privilege then null;
  end;
  begin
    perform external_ref from public.presence_proofs;
    raise exception 'authenticated could read external refs';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role service_role;
do $$
declare
  d uuid := md5('s6-drop')::uuid;
  u1 uuid := md5('s6-user-1')::uuid;
  u2 uuid := md5('s6-user-2')::uuid;
  u3 uuid := md5('s6-user-3')::uuid;
  h1 uuid; h1b uuid; h2 uuid; h3 uuid;
begin
  h1b := public.reserve_drop_seat(d, u1);
  assert public.attach_drop_session(h1b, 'sess-old'), 'attach old';
  h1 := public.reserve_drop_seat(d, u1);
  assert h1 is not null and h1 <> h1b, 'a repeat tap replaces the hold';
  assert (select reserved_count from public.drop_inventory where flyer_id = d) = 1, 'one active hold per person';
  h2 := public.reserve_drop_seat(d, u2);
  assert h2 is not null, 'second seat';
  assert public.reserve_drop_seat(d, u3) is null, 'sold out at capacity';
  assert public.reserve_drop_seat(md5('s6-old')::uuid, u3) is null, 'no inventory';

  -- Expiry reaping frees a seat.
  reset role;
  update private.drop_holds set expires_at = now() - interval '1 second' where id = h2;
  set local role service_role;
  h3 := public.reserve_drop_seat(d, u3);
  assert h3 is not null, 'expired hold reaped';
  assert (select reserved_count from public.drop_inventory where flyer_id = d) = 2, 'reserved count after reap';

  assert public.attach_drop_session(h1, 'sess-1'), 'attach';
  assert public.commit_drop_seat('sess-1') = 'completed', 'commit';
  assert public.commit_drop_seat('sess-1') = 'completed', 'idempotent commit';
  assert (select claimed_count from public.drop_inventory where flyer_id = d) = 1, 'claimed once';
  assert (select reserved_count from public.drop_inventory where flyer_id = d) = 1, 'reserved decremented once';
  assert exists (select 1 from public.rsvps where user_id = u1 and flyer_id = d and status = 'going'), 'going rsvp';
  assert exists (select 1 from public.presence_proofs where user_id = u1 and flyer_id = d and method = 'checkout' and revoked_at is null), 'proof';
  assert public.reserve_drop_seat(d, u1) is null, 'no second claim after completion';

  -- Reversal frees the seat and revokes presence. Replays change nothing.
  assert public.reverse_drop_seat('sess-1'), 'reverse';
  assert not public.reverse_drop_seat('sess-1'), 'reverse once';
  assert public.commit_drop_seat('sess-1') = 'reversed', 'no commit after reversal';
  assert (select claimed_count from public.drop_inventory where flyer_id = d) = 0, 'claimed back to zero';
  assert (select revoked_at is not null from public.presence_proofs where user_id = u1 and flyer_id = d), 'proof revoked';

  -- Release by session and by hold are idempotent.
  assert public.attach_drop_session(h3, 'sess-3'), 'attach 3';
  assert public.release_drop_seat('sess-3'), 'release';
  assert not public.release_drop_seat('sess-3'), 'release once';
  assert not public.release_drop_hold(h3), 'release hold once';
  assert (select reserved_count from public.drop_inventory where flyer_id = d) = 0, 'no reserved seats left';

  -- A payment that completes after its hold expired still commits while a seat is free.
  assert public.commit_drop_seat('sess-3') = 'completed', 'late commit';
  assert public.commit_drop_seat('nope') = 'unknown', 'unknown session';
  -- Paying the replaced session gives the seat once and frees the newer hold.
  assert public.reverse_drop_seat('sess-3'), 'free a seat';
  assert public.commit_drop_seat('sess-old') = 'completed', 'old paid session commits';
  reset role;
  assert (select count(*) from private.drop_holds where user_id = u1 and flyer_id = d and status = 'held') = 0, 'no extra hold';
  set local role service_role;

  -- Presence: window, idempotency and revocation recovery.
  assert public.record_presence(u2, d, 'venue_code', 'vc:1') = 'verified', 'venue code';
  assert public.record_presence(u2, d, 'venue_code', 'vc:1') = 'duplicate', 'duplicate ref';
  assert public.record_presence(u2, md5('s6-old')::uuid, 'pos_spend', 'pos:1') = 'out_of_window', 'old event';
  assert public.record_presence(u2, d, 'checkout', 'x') = 'invalid', 'checkout only through commit';
  assert public.record_presence(u1, d, 'pos_spend', 'pos:2') = 'verified', 'revoked proof can be re-verified';
  assert (select revoked_at is null and method = 'pos_spend' from public.presence_proofs where user_id = u1 and flyer_id = d), 'restored';
  assert (select claimed_count + reserved_count <= capacity from public.drop_inventory where flyer_id = d), 'never oversold';

  -- Yield upsert: same trigger updates in place and never shrinks below taken seats.
  h1 := public.upsert_merchant_drop('t-1', 'Flash', null, 'food', 40.72, -73.99, null, now(), now() + interval '1 hour', 3, 'Perk', 'Kitchen');
  assert (select boosted and source = 'user' from public.flyers where id = h1), 'boosted drop';
  assert public.reserve_drop_seat(h1, u2) is not null, 'seat on new drop';
  assert public.upsert_merchant_drop('t-1', 'Flash 2', null, 'food', 40.72, -73.99, null, now(), now() + interval '1 hour', 0 + 1, 'Perk', 'Kitchen') = h1, 'same drop';
  assert (select capacity from public.drop_inventory where flyer_id = h1) = 1, 'capacity floors at taken seats';
  assert (select title from public.flyers where id = h1) = 'Flash 2', 'title updated';
end $$;

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', md5('s6-user-4')::text, true);
do $$
begin
  assert public.link_neighborhood(repeat('a', 64)), 'link';
  assert not public.link_neighborhood('not-a-hash'), 'reject bad alias';
end $$;
reset role;
do $$ begin assert public.user_for_alias(repeat('a', 64)) = md5('s6-user-4')::uuid, 'alias lookup'; end $$;

rollback;
