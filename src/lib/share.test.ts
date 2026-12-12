import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { flyerShareUrl, shareFlyer } from './share.ts'
import type { Flyer } from './types.ts'

const flyer = { id: 'abc', title: 'Rooftop Jam' } as Flyer

const g = globalThis as Record<string, unknown>
const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
const origLoc = Object.getOwnPropertyDescriptor(globalThis, 'location')

function stub(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, { configurable: true, value })
}

function restore(name: string, desc: PropertyDescriptor | undefined): void {
  if (desc) Object.defineProperty(globalThis, name, desc)
  else delete g[name]
}

afterEach(() => {
  restore('navigator', origNav)
  restore('location', origLoc)
})

test('flyerShareUrl builds the deep link', () => {
  assert.equal(flyerShareUrl('abc', 'https://flyer.app'), 'https://flyer.app/?flyer=abc')
})

test('uses navigator.share when present', async () => {
  const calls: { title: string; text: string; url: string }[] = []
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', {
    share: async (d: { title: string; text: string; url: string }) => {
      calls.push(d)
    },
  })
  assert.equal(await shareFlyer(flyer), 'shared')
  assert.equal(calls.length, 1)
  assert.ok(calls[0].url.endsWith('?flyer=abc'))
  assert.equal(calls[0].title, 'Rooftop Jam')
})

test('copies to clipboard without share', async () => {
  const copied: string[] = []
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', { clipboard: { writeText: async (t: string) => void copied.push(t) } })
  assert.equal(await shareFlyer(flyer), 'copied')
  assert.deepEqual(copied, ['https://flyer.app/?flyer=abc'])
})

test('AbortError counts as shared and does not copy', async () => {
  const copied: string[] = []
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', {
    share: async () => {
      throw new DOMException('cancelled', 'AbortError')
    },
    clipboard: { writeText: async (t: string) => void copied.push(t) },
  })
  assert.equal(await shareFlyer(flyer), 'shared')
  assert.deepEqual(copied, [])
})

test('other share errors fall back to clipboard', async () => {
  const copied: string[] = []
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', {
    share: async () => {
      throw new DOMException('denied', 'NotAllowedError')
    },
    clipboard: { writeText: async (t: string) => void copied.push(t) },
  })
  assert.equal(await shareFlyer(flyer), 'copied')
  assert.equal(copied.length, 1)
})

test('throws when neither share nor clipboard exists', async () => {
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', {})
  await assert.rejects(shareFlyer(flyer), /not supported/)
})

test('invite sharing reports cancellation without copying or changing regular Share', async () => {
  const { shareInvite } = await import('./share.ts')
  const event = { ...flyer, id: '00000000-0000-4000-8000-020000000037' }
  const code = 'fa820a15-f0fe-4511-8b85-a802a6312b55'
  const copied: string[] = []
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', {
    share: async () => { throw new DOMException('cancelled', 'AbortError') },
    clipboard: { writeText: async (t: string) => void copied.push(t) },
  })
  assert.equal(await shareInvite(event, code), 'cancelled')
  assert.deepEqual(copied, [])
  assert.equal(await shareFlyer(event), 'shared')
})

test('invite clipboard fallback and explicit copy keep the code out of ordinary links', async () => {
  const { copyInvite, shareInvite } = await import('./share.ts')
  const event = { ...flyer, id: '00000000-0000-4000-8000-020000000037' }
  const code = 'fa820a15-f0fe-4511-8b85-a802a6312b55'
  const copied: string[] = []
  stub('location', { origin: 'https://flyer.app' })
  stub('navigator', { clipboard: { writeText: async (t: string) => void copied.push(t) } })
  assert.equal(await shareInvite(event, code), 'copied')
  await copyInvite(event, code)
  await shareFlyer(event)
  const ordinary = flyerShareUrl(event.id, 'https://flyer.app')
  assert.deepEqual(copied, [ordinary + '&invite=' + code, ordinary + '&invite=' + code, ordinary])
  stub('navigator', {})
  await assert.rejects(copyInvite(event, code), /not supported/)
})
