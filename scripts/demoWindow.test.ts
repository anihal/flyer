import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { renewExpired } from '../netlify/functions/renew-demo.mts'
import { buildDemoData } from '../src/data/demoCatalog.ts'
import { buildPersistentDemo } from './demoWindow.ts'

for (const timestamp of ['2026-12-10T07:12:00Z', '2026-12-12T23:41:00Z', '2027-01-01T05:00:05Z']) {
  test(`demo window preserves starts, stop ETAs and three historical rows at ${timestamp}`, () => {
    const now = new Date(timestamp)
    const original = buildDemoData(now)
    const { data, active } = buildPersistentDemo(now)
    assert.equal(active.length, 100)
    assert.deepEqual(active.map(f => f.id), original.flyers.filter(f => Date.parse(f.ends_at) > now.getTime()).map(f => f.id))
    assert.deepEqual(data.flyers.slice(30, 33), original.flyers.slice(30, 33))
    assert.deepEqual(data.crawlStops, original.crawlStops)
    const ends = new Set(active.map(f => f.ends_at))
    assert.equal(ends.size, 1)
    const end = active[0].ends_at
    assert.ok(Date.parse(end) >= Date.parse('2026-12-14T00:00:00-05:00'))
    assert.ok(Date.parse(end) >= now.getTime() + 48 * 3_600_000)
    assert.ok(end.endsWith('T05:00:00.000Z'))
    const expected = original.flyers.map(f => Date.parse(f.ends_at) > now.getTime() ? { ...f, ends_at: end } : f)
    assert.deepEqual(data.flyers, expected)
  })
}

test('renewal only patches expired demo times and their matching catalog stops', async () => {
  const now = new Date('2026-12-17T05:00:00Z')
  const { data, active } = buildPersistentDemo(now)
  const [stop, concurrent] = data.crawlStops
  const flyer = active.find(f => f.id === stop.flyer_id)!
  const calls: Request[] = []
  const client = createClient('https://mock.invalid', 'test', {
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init)
        calls.push(request)
        if (request.method === 'GET') {
          return Response.json([{ id: flyer.id }, { id: concurrent.flyer_id }, { id: data.flyers[30].id }, { id: 'other' }])
        }
        const id = new URL(request.url).searchParams.get('id')
        return Response.json(id === `eq.${flyer.id}` ? [{ id: flyer.id }] : [])
      },
    },
  })
  assert.equal(await renewExpired(client, now), 1)
  assert.equal(calls.length, 4)
  const [lookup, first, second, eta] = calls
  assert.equal(new URL(lookup.url).searchParams.get('id'), `in.(${active.map(f => f.id).join(',')})`)
  for (const request of [lookup, first, second]) {
    const url = new URL(request.url)
    assert.equal(url.pathname, '/rest/v1/flyers')
    assert.equal(url.searchParams.get('ends_at'), `lte.${now.toISOString()}`)
  }
  const update = [first, second].find(req => new URL(req.url).searchParams.get('id') === `eq.${flyer.id}`)!
  assert.equal(update.method, 'PATCH')
  assert.equal(new URL(update.url).searchParams.get('created_by'), `eq.${flyer.created_by}`)
  assert.deepEqual(await update.json(), { starts_at: flyer.starts_at, ends_at: flyer.ends_at })
  assert.equal(eta.method, 'PATCH')
  assert.equal(new URL(eta.url).pathname, '/rest/v1/crawl_stops')
  assert.deepEqual(Object.fromEntries(new URL(eta.url).searchParams), {
    crawl_id: `eq.${stop.crawl_id}`, flyer_id: `eq.${flyer.id}`, position: `eq.${stop.position}`,
  })
  assert.deepEqual(await eta.json(), { eta: stop.eta })
})
