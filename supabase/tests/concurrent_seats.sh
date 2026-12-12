#!/usr/bin/env bash
# Disposable database only. Usage: PSQL="psql -h host -U user -d db" supabase/tests/concurrent_seats.sh
# Ten sessions reserve a capacity-2 drop at once. Exactly two must get a hold.
set -euo pipefail
P="${PSQL:?set PSQL} -qtAX -v ON_ERROR_STOP=1"
$P <<'SQL'
insert into auth.users(id) select md5('race-' || i)::uuid from generate_series(1, 10) i on conflict do nothing;
insert into public.users(id, name) select md5('race-' || i)::uuid, 'Race ' || i from generate_series(1, 10) i on conflict do nothing;
delete from public.flyers where id = md5('race-drop')::uuid;
insert into public.flyers(id, title, vibe, lat, lng, starts_at, ends_at, source, boosted)
values (md5('race-drop')::uuid, 'Race', 'food', 40, -74, now(), now() + interval '1 hour', 'user', true);
insert into public.drop_inventory(flyer_id, capacity, perk_label, merchant_name) values (md5('race-drop')::uuid, 2, 'Perk', 'Kitchen');
SQL
out=$(mktemp -d)
for i in $(seq 1 10); do
  $P -c "set role service_role; select coalesce(public.reserve_drop_seat(md5('race-drop')::uuid, md5('race-$i')::uuid)::text, 'none')" >"$out/$i" &
done
wait
held=$(grep -L none "$out"/* | wc -l)
state=$($P -c "select claimed_count + reserved_count || '/' || capacity from public.drop_inventory where flyer_id = md5('race-drop')::uuid")
# Redirect confirmation and webhook commit the same paid session at once, then a reversal arrives.
hold=$(grep -lv none "$out"/* | head -1 | xargs cat)
$P -c "set role service_role; select public.attach_drop_session('$hold'::uuid, 'race-session')" >/dev/null
for i in 1 2; do $P -c "set role service_role; select public.commit_drop_seat('race-session')" >"$out/c$i" & done
wait
claimed=$($P -c "select claimed_count from public.drop_inventory where flyer_id = md5('race-drop')::uuid")
$P -c "set role service_role; select public.reverse_drop_seat('race-session')" >/dev/null
replay=$($P -c "set role service_role; select public.commit_drop_seat('race-session')")
after=$($P -c "select claimed_count || ':' || (select count(*) from public.presence_proofs where external_ref = 'checkout:race-session' and revoked_at is not null) from public.drop_inventory where flyer_id = md5('race-drop')::uuid")
$P -c "delete from public.flyers where id = md5('race-drop')::uuid; delete from auth.users where id in (select md5('race-' || i)::uuid from generate_series(1, 10) i); delete from public.users where id in (select md5('race-' || i)::uuid from generate_series(1, 10) i)"
echo "holds=$held seats=$state claimed_after_double_commit=$claimed after_reverse=$after replay=$replay"
[ "$held" -eq 2 ] && [ "$state" = "2/2" ] && [ "$claimed" = "1" ] && [ "$after" = "0:1" ] && [ "$replay" = "reversed" ]
