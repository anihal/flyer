import assert from 'node:assert/strict'
import test from 'node:test'
import { stitchNightOut, WALK_RADIUS_M } from './nightStitcher.ts'
import type { Flyer } from './types.ts'
import { demoPartnersFor, isDemoPartner } from '../data/demoPartners.ts'

const flyer: Flyer = {
  id: 'f1', title: 'Rooftop Set', description: null, vibe: 'music', lat: 40.72, lng: -73.988, address: null,
  starts_at: '2026-12-13T02:00:00.000Z', ends_at: '2026-12-13T05:00:00.000Z', // 9pm–12am ET
  image_url: null, source: 'web', source_url: 'https://example.org', created_by: null, boosted: false,
}
const partner = { name: 'Example Bar', neighborhood: 'Lower East Side', offer: '2x points', url: 'https://www.bilt.com/rewards/merchant/x' }
const here = { lng: flyer.lng, lat: flyer.lat }

test('returns null for ended flyers and empty offers', () => {
  assert.equal(stitchNightOut(flyer, [partner], new Date('2026-12-13T05:00:00Z'), here), null)
  assert.equal(stitchNightOut(flyer, [], new Date('2026-12-13T00:00:00Z'), here), null)
  assert.equal(stitchNightOut(flyer, [{ ...partner, name: ' ' }], new Date('2026-12-13T00:00:00Z'), here), null)
})

test('pairs a pre-show leg 75 minutes before a start at least 45 minutes away', () => {
  const night = stitchNightOut(flyer, [partner], new Date('2026-12-13T01:15:00Z'), here)
  assert.equal(night?.leg, 'pre')
  assert.equal(night?.partnerTimeLabel, '7:45pm')
  assert.equal(night?.flyerTimeLabel, '9pm')
  assert.equal(night?.summaryText, '7:45pm drinks at Example Bar · 2x points → 9pm Rooftop Set')
})

test('pairs a post-show leg at the end for live or soon flyers, across midnight in NYC time', () => {
  const soon = stitchNightOut(flyer, [partner], new Date('2026-12-13T01:16:00Z'), here)
  assert.equal(soon?.leg, 'post')
  assert.equal(soon?.partnerTimeLabel, '12am')
  const live = stitchNightOut(flyer, [partner], new Date('2026-12-13T03:00:00Z'), here)
  assert.equal(live?.flyerTimeLabel, 'now')
  assert.equal(live?.summaryText, 'now Rooftop Set → 12am late bite at Example Bar · 2x points')
  assert.equal(live?.partnerAt, '2026-12-13T05:00:00.000Z')
})

test('suggests Lyft only beyond the walking radius', () => {
  const now = new Date('2026-12-13T00:00:00Z')
  assert.equal(stitchNightOut(flyer, [partner], now, here)?.suggestLyft, false)
  const far = { lng: flyer.lng, lat: flyer.lat + (WALK_RADIUS_M + 100) / 111_000 }
  assert.equal(stitchNightOut(flyer, [partner], now, far)?.suggestLyft, true)
})

test('does not mutate inputs', () => {
  const offers = [partner]
  const before = JSON.stringify([flyer, offers])
  const night = stitchNightOut(flyer, offers, new Date('2026-12-13T00:00:00Z'), here)
  assert.ok(night)
  night.partner.name = 'changed'
  assert.equal(JSON.stringify([flyer, offers]), before)
})

test('demo partners are invented, unlinked and fall back outside known areas', () => {
  const [les] = demoPartnersFor(here)
  assert.equal(les.neighborhood, 'Lower East Side')
  assert.ok(isDemoPartner(les))
  assert.equal(demoPartnersFor({ lng: -73.9, lat: 40.85 })[0].neighborhood, null)
})
