import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getEventSources } from './index.ts'
import { createStringSource } from './string.ts'

const now = new Date('2026-12-11T23:00:00Z')
const api = 'https://string.test'
const url = 'https://venue.test/show'
const show = {
  title: 'Jazz night', startsAt: '2026-12-11T21:00:00', endsAt: '2026-12-11T23:00:00',
  address: '123 Broadway, Manhattan', lat: 40.72, lng: -74,
}

test('registry keeps permits and puts configured String first with its default URL', async () => {
  const original = process.env
  try {
    process.env = {}
    assert.deepEqual(getEventSources().map(source => source.name), ['nyc-permits'])
    process.env = { STRING_API_KEY: 'test' }
    const sources = getEventSources(async input => {
      assert.equal(String(input), 'https://request.usestring.ai/v1/search')
      return Response.json({ results: [] })
    })
    assert.deepEqual(sources.map(source => source.name), ['string', 'nyc-permits'])
    await sources[0].fetchEvents(now, 1)
  } finally {
    process.env = original
  }
})

test('uses authenticated search and JSON extraction, deduplicates URLs and converts NYC times', async () => {
  const source = createStringSource(api, 'test', async (input, init) => {
    assert.equal(init?.method, 'POST')
    assert.ok(init.signal instanceof AbortSignal)
    const headers = new Headers(init.headers)
    assert.equal(headers.get('Authorization'), 'Bearer test')
    assert.equal(headers.get('Content-Type'), 'application/json')
    const body = JSON.parse(String(init.body))
    if (String(input) === api + '/v1/search') {
      assert.match(body.query, /tonight/)
      assert.match(body.query, /NYC/)
      return Response.json({ results: [{ url }, { url }, { url: 'file:///invalid' }] })
    }
    assert.equal(String(input), api + '/v1/fetch')
    assert.equal(body.url, url)
    assert.equal(body.format, 'json')
    for (const key of Object.keys(show)) assert.ok(body.jsonSchema.properties[key])
    return Response.json(show)
  })
  const events = await source.fetchEvents(now, 10)
  assert.equal(events.length, 1)
  assert.equal(events[0].url, url)
  assert.equal(events[0].startsAt, '2026-12-12T02:00:00.000Z')
  assert.equal(events[0].endsAt, '2026-12-12T04:00:00.000Z')
})

test('drops missing fields and extraction fallbacks, geocodes missing coordinates without sending credentials', async () => {
  const pages = [
    { startsAt: show.startsAt }, { title: 'Unknown' }, { extracted: false, data: 'HTML' },
    { ...show, startsAt: '2026-12-11T21:00:00-05:00', lat: null, lng: null },
  ]
  const source = createStringSource(api, 'test', async (input, init) => {
    if (String(input).endsWith('/search') && init?.method === 'POST') {
      return Response.json({ results: pages.map((_, i) => ({ url: url + i })) })
    }
    if (String(input).endsWith('/fetch')) {
      return Response.json(pages[Number(JSON.parse(String(init?.body)).url.slice(-1))])
    }
    assert.equal(new URL(String(input)).searchParams.get('text'), show.address)
    assert.equal(new Headers(init?.headers).has('Authorization'), false)
    return Response.json({ features: [{ geometry: { coordinates: [show.lng, show.lat] } }] })
  })
  const events = await source.fetchEvents(now, 10)
  assert.equal(events.length, 1)
  assert.equal(events[0].startsAt, '2026-12-12T02:00:00.000Z')
  assert.equal(events[0].lat, show.lat)
  assert.equal(events[0].lng, show.lng)
})

test('respects search, extraction and result limits', async () => {
  let searches = 0
  let fetches = 0
  const source = createStringSource(api, 'test', async input => {
    if (String(input).endsWith('/search')) {
      searches++
      return Response.json({ results: Array.from({ length: 50 }, (_, i) => ({ url: url + i })) })
    }
    fetches++
    return Response.json(show)
  })
  assert.equal((await source.fetchEvents(now, 50)).length, 12)
  assert.ok(searches <= 3)
  assert.equal(fetches, 12)
  assert.equal((await source.fetchEvents(now, 1)).length, 1)
})

test('reports String auth and rate failures on either endpoint', async () => {
  for (const status of [401, 429]) {
    const source = createStringSource(api, 'test', async input => {
      if (status === 429 && String(input).endsWith('/search')) return Response.json({ results: [{ url }] })
      return new Response(null, { status })
    })
    await assert.rejects(source.fetchEvents(now, 1), new RegExp('string.*' + status))
  }
})

test('uses the final page URL instead of a temporary String redirect', async () => {
  const search = JSON.parse(readFileSync(new URL('../__fixtures__/string-search.json', import.meta.url), 'utf8'))
  const page = JSON.parse(readFileSync(new URL('../__fixtures__/string-fetch.json', import.meta.url), 'utf8'))
  const final = 'https://venue.test/concert'
  const source = createStringSource(api, 'test', async input => {
    if (String(input).endsWith('/search')) return Response.json(search)
    return Response.json(show, { headers: { 'x-final-url': final } })
  })
  const [event] = await source.fetchEvents(now, 1)
  assert.equal(event.url, final)
  assert.equal(event.externalId, final)

  const invalid = createStringSource(api, 'test', async input =>
    String(input).endsWith('/search') ? Response.json(search) : Response.json(page, { headers: { 'x-final-url': final } }))
  assert.deepEqual(await invalid.fetchEvents(now, 1), [])
})

test('drops temporary search links without a final URL even behind a custom API host', async () => {
  const search = JSON.parse(readFileSync(new URL('../__fixtures__/string-search.json', import.meta.url), 'utf8'))
  const source = createStringSource(api, 'test', async input =>
    String(input).endsWith('/search') ? Response.json(search) : Response.json(show))
  assert.deepEqual(await source.fetchEvents(now, 1), [])
})
