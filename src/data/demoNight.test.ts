import assert from 'node:assert/strict'
import test from 'node:test'
import { distanceMeters } from '../lib/geo.ts'
import { isSponsoredFlyer } from '../lib/referralRewards.ts'
import { neighborhoodFor } from '../lib/rewards.ts'
import { formatClock, nightKey } from '../lib/time.ts'
import { buildDemoData } from './demoCatalog.ts'
import { ALEX_ID, BAR_ID, buildDemoNight, DJ_ID, PAULIE_ID, SET_ID, TONY_ID } from './demoNight.ts'

const now = new Date('2026-12-12T11:00:00-05:00')
const data = buildDemoNight(now)

test('local cast is isolated, deterministic and connected with reciprocal, unique links', () => {
  assert.deepEqual(data, buildDemoNight(now))
  const generic = buildDemoData(now)
  assert.ok(!generic.users.some(u => [TONY_ID, DJ_ID, ALEX_ID, PAULIE_ID].includes(u.id)))
  assert.ok(!generic.flyers.some(f => [SET_ID, BAR_ID].includes(f.id)))
  assert.equal(new Set(data.users.map(u => u.id)).size, data.users.length)
  assert.equal(new Set(data.users.map(u => u.name)).size, data.users.length)
  assert.equal(new Set(data.flyers.map(f => f.id)).size, data.flyers.length)
  assert.equal(data.users.find(u => u.id === TONY_ID)?.name, 'Tony Soprano')
  assert.match(data.users.find(u => u.id === DJ_ID)!.name, /DJ D-Sol.*demo/i)
  const links = new Set(data.friendships.map(f => f.user_id + f.friend_id))
  assert.equal(links.size, data.friendships.length)
  for (const { user_id, friend_id } of data.friendships) {
    assert.notEqual(user_id, friend_id)
    assert.ok(links.has(friend_id + user_id))
  }
  const connected = new Set([TONY_ID])
  for (const id of connected) {
    for (const f of data.friendships) if (id === f.user_id) connected.add(f.friend_id)
  }
  assert.deepEqual(connected, new Set(data.users.map(u => u.id)))
  assert.deepEqual(new Set(data.rsvps.map(r => r.user_id)), connected)
})

test('Tony sees only the three set friends and five other bar friends before booking', () => {
  const friends = data.friendships.filter(f => f.user_id === TONY_ID).map(f => f.friend_id)
  function guests(id: string) {
    return data.rsvps.filter(r => r.flyer_id === id).map(r => {
      assert.ok(friends.includes(r.user_id))
      assert.equal(r.status, 'going')
      return data.users.find(u => u.id === r.user_id)!.name
    }).sort()
  }
  assert.deepEqual(guests(SET_ID), ['Alex Mahaffey', 'Paulie Gualtieri', 'Silvio Dante'])
  assert.deepEqual(guests(BAR_ID), ['Adriana La Cerva', 'Artie Bucco', 'Carmela Soprano', 'Christopher Moltisanti', 'Janice Soprano'])
})

test('Williamsburg offers dinner before the boosted set and a free bar within walking distance', () => {
  const set = data.flyers.find(f => f.id === SET_ID)!
  const bar = data.flyers.find(f => f.id === BAR_ID)!
  assert.equal(set.title, 'Afterglow')
  assert.equal(set.created_by, DJ_ID)
  assert.ok(set.boosted)
  assert.ok(Date.parse(set.starts_at) > +now)
  assert.equal(neighborhoodFor(set), 'Williamsburg')
  assert.equal(bar.title, 'Back to the ’80s')
  assert.ok(!bar.boosted && !isSponsoredFlyer(bar.id))
  assert.ok(distanceMeters(set, bar) < 600)
  const dinners = data.flyers.filter(f => f.vibe === 'food' && distanceMeters(set, f) < 600 &&
    formatClock(new Date(f.starts_at)) === '7:30pm' && f.ends_at < set.starts_at)
  assert.ok(dinners.length >= 2)
  const otherShows = data.flyers.filter(f => f.created_by === DJ_ID && f.id !== SET_ID)
  assert.equal(otherShows.filter(f => Date.parse(f.ends_at) < +now).length, 3)
  assert.equal(otherShows.filter(f => f.starts_at > bar.ends_at).length, 6)
})

test('set and bar stay on the same NYC night through midnight and DST changes', () => {
  for (const date of [now, new Date('2026-03-07T16:00Z'), new Date('2026-11-01T04:30Z')]) {
    const { flyers } = buildDemoNight(date)
    const set = flyers.find(f => f.id === SET_ID)!
    const bar = flyers.find(f => f.id === BAR_ID)!
    const times = [set.starts_at, set.ends_at, bar.starts_at, bar.ends_at].map(t => new Date(t))
    assert.ok(times.every(t => nightKey(t) === nightKey(date)))
    assert.deepEqual(times.map(formatClock), ['9pm', '12am', '12:15am', '3am'])
    assert.equal(Date.parse(bar.starts_at) - Date.parse(set.ends_at), 15 * 60_000)
  }
})
