import assert from 'node:assert/strict'
import test from 'node:test'
import { buildSeedData } from '../data/seed.ts'
import { parseBiltMemberContext } from './bilt.ts'
import { offersForFlyer } from './partnerOffers.ts'

const flyer = buildSeedData(new Date('2026-12-11T21:00:00-05:00')).flyers[0]
const cafe = {
  name: 'Example Cafe', neighborhood: '  lower EAST side ', offer: '2x points',
  url: 'https://www.bilt.com/rewards/merchant/example',
}

test('matches the flyer neighborhood exactly after trimming and folding case', () => {
  const member = parseBiltMemberContext({
    connected: true, neighborhood: 'Chelsea',
    partners: [cafe, { ...cafe, neighborhood: 'Chelsea' }, { ...cafe, neighborhood: 'East Side' }],
  })
  assert.deepEqual(offersForFlyer(flyer, member), [cafe])
  assert.deepEqual(offersForFlyer({ ...flyer, lat: 40.81 }, member), [])
  assert.deepEqual(offersForFlyer(flyer, { ...member, connected: false }), [])
})

test('omits missing neighborhoods, empty offers and links rejected by the member parser', () => {
  const member = parseBiltMemberContext({
    connected: true,
    partners: [
      { ...cafe, neighborhood: null },
      { ...cafe, offer: '  ' },
      { ...cafe, url: 'https://example.org/' },
    ],
  })
  assert.deepEqual(offersForFlyer(flyer, member), [])
})

test('returns at most three matching offers in snapshot order', () => {
  const partners = ['A', 'B', 'C', 'D'].map(name => ({ ...cafe, name }))
  const member = parseBiltMemberContext({ connected: true })
  assert.deepEqual(offersForFlyer(flyer, { ...member, partners }), partners.slice(0, 3))
})
