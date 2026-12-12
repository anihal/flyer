-- Disposable database only. Run after 0001 and 0002. The separate two-session check
-- races accept_referral for the same guest with host A's and host B's codes.
begin;
set local plpgsql.check_asserts = on;

insert into auth.users(id) select md5('rf-user-' || i)::uuid from generate_series(1, 8) i;
insert into public.users(id, name) select md5('rf-user-' || i)::uuid, 'Test ' || i from generate_series(1, 8) i;
insert into public.flyers(id, title, vibe, lat, lng, starts_at, ends_at, source)
select md5('rf-event-' || i)::uuid, 'Event ' || i, 'party', 40, -74,
  now() - interval '2 hours', now() + case when i = 3 then interval '-1 hour' else interval '1 hour' end, 'user'
from generate_series(1, 3) i;

set local role anon;
do $$
begin
  begin
    perform public.my_referrals();
    raise exception 'anon could read referrals';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_referral(md5('rf-event-1')::uuid);
    raise exception 'anon could mint codes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.accept_referral(md5('rf-event-1')::uuid, gen_random_uuid());
    raise exception 'anon could accept';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
do $$
declare
  a uuid := md5('rf-user-1')::uuid;
  b uuid := md5('rf-user-2')::uuid;
  g uuid := md5('rf-user-3')::uuid;
  f uuid := md5('rf-event-1')::uuid;
  other uuid := md5('rf-event-2')::uuid;
  expired uuid := md5('rf-event-3')::uuid;
  code uuid;
  second_code uuid;
begin
  perform set_config('request.jwt.claim.sub', a::text, true);
  begin
    perform * from private.referral_invites;
    raise exception 'exposed invite codes';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from private.referral_attributions;
    raise exception 'guest could delete attribution history';
  exception when insufficient_privilege then null;
  end;
  code := public.create_referral(f);
  assert code = public.create_referral(f);
  assert public.create_referral(expired) is null;
  assert public.accept_referral(f, code) = 'ineligible';
  assert not exists (select from public.rsvps where user_id = a);
  perform set_config('request.jwt.claim.sub', b::text, true);
  second_code := public.create_referral(f);
  perform set_config('rf.other_code', public.create_referral(other)::text, true);
  assert second_code <> code;
  perform set_config('request.jwt.claim.sub', g::text, true);
  assert public.accept_referral(other, code) <> 'accepted';
  assert public.accept_referral(expired, code) <> 'accepted';
  assert public.accept_referral(f, gen_random_uuid()) <> 'accepted';
  assert not exists (select from public.rsvps where user_id = g);
  insert into public.rsvps(user_id, flyer_id, status) values (g, f, 'interested');
  assert public.accept_referral(f, code) = 'accepted';
  assert public.accept_referral(f, second_code) = 'ineligible';
  assert exists (select from public.rsvps where user_id = g and flyer_id = f and status = 'going');
  assert (select joined_by_invite and guests = 0 from public.my_referrals() where flyer_id = f);

  perform set_config('request.jwt.claim.sub', md5('rf-user-4'), true);
  assert public.accept_referral(f, code) = 'accepted';
  perform set_config('request.jwt.claim.sub', b::text, true);
  assert not exists (select from public.my_referrals());
  perform set_config('request.jwt.claim.sub', a::text, true);
  assert (select guests = 2 and not joined_by_invite from public.my_referrals() where flyer_id = f);

  perform set_config('request.jwt.claim.sub', g::text, true);
  delete from public.rsvps where user_id = g and flyer_id = f;
  assert public.accept_referral(f, second_code) = 'ineligible';
  assert not exists (select from public.rsvps where user_id = g and flyer_id = f);
  assert not exists (select from public.my_referrals());
  insert into public.rsvps(user_id, flyer_id, status) values (g, f, 'going');
  assert not exists (select from public.my_referrals());
  perform set_config('request.jwt.claim.sub', a::text, true);
  assert (select guests = 1 from public.my_referrals() where flyer_id = f);

  perform set_config('request.jwt.claim.sub', md5('rf-user-5'), true);
  insert into public.rsvps(user_id, flyer_id, status) values (auth.uid(), f, 'going');
  assert public.accept_referral(f, code) = 'ineligible';
  update public.rsvps set status = 'interested' where user_id = auth.uid() and flyer_id = f;
  assert public.accept_referral(f, code) = 'ineligible';
  assert (select status = 'interested' from public.rsvps where user_id = auth.uid() and flyer_id = f);
  perform set_config('request.jwt.claim.sub', md5('rf-user-6'), true);
  assert public.accept_referral(f, code) = 'accepted';
  update public.rsvps set flyer_id = other where user_id = auth.uid() and flyer_id = f;
  assert public.accept_referral(f, second_code) = 'ineligible';
  assert not exists (select from public.my_referrals());
  perform set_config('rf.test_code', code::text, true);
end $$;
reset role;

update public.flyers set ends_at = now() - interval '1 minute' where id = md5('rf-event-2')::uuid;
update public.flyers set starts_at = now() - interval '1 hour' where id = md5('rf-event-1')::uuid;
set local role authenticated;
do $$
declare
  f uuid := md5('rf-event-1')::uuid;
  code uuid := current_setting('rf.test_code')::uuid;
  fresh uuid;
begin
  perform set_config('request.jwt.claim.sub', md5('rf-user-1'), true);
  assert not exists (select from public.my_referrals());
  fresh := public.create_referral(f);
  assert code <> fresh;
  -- A carried Going still counts as a prior RSVP for the new occurrence.
  perform set_config('request.jwt.claim.sub', md5('rf-user-4'), true);
  delete from public.rsvps where user_id = auth.uid() and flyer_id = f;
  assert public.accept_referral(f, fresh) = 'ineligible', 'reseeded Going earned credit after cancellation';
  assert not exists (select from public.rsvps where user_id = auth.uid() and flyer_id = f);
  insert into public.rsvps(user_id, flyer_id, status) values (auth.uid(), f, 'going');
  assert not exists (select from public.my_referrals());
  perform set_config('request.jwt.claim.sub', md5('rf-user-7'), true);
  assert public.accept_referral(f, code) = 'unavailable';
  assert public.accept_referral(md5('rf-event-2')::uuid, current_setting('rf.other_code')::uuid) = 'unavailable';
  assert not exists (select from public.rsvps where user_id = auth.uid());
  assert public.accept_referral(f, fresh) = 'accepted';
  update public.rsvps set status = 'interested' where user_id = auth.uid() and flyer_id = f;
  assert not exists (select from public.my_referrals());
  assert public.accept_referral(f, fresh) = 'ineligible';
  perform set_config('request.jwt.claim.sub', md5('rf-user-8'), true);
  assert public.accept_referral(f, fresh) = 'accepted';
end $$;
reset role;
delete from public.users where id = md5('rf-user-4')::uuid;
delete from public.users where id = md5('rf-user-1')::uuid;
set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', md5('rf-user-8'), true);
  assert not exists (select from public.my_referrals());
  assert exists (select from public.rsvps where user_id = auth.uid() and status = 'going');
end $$;
reset role;
delete from public.flyers where id in (md5('rf-event-1')::uuid, md5('rf-event-2')::uuid);
do $$
begin
  assert not exists (select from private.referral_invites);
  assert not exists (select from private.referral_attributions);
end $$;
rollback;
