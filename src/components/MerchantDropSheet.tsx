import { useState } from 'react'
import type { FormEvent } from 'react'
import type { MerchantDropInput } from '../lib/localYield.ts'
import type { LngLat } from '../lib/geo.ts'
import { VIBES } from '../lib/types.ts'
import type { Vibe } from '../lib/types.ts'

interface MerchantDropSheetProps {
  mode: 'local' | 'supabase'
  origin: LngLat
  onPublish(input: MerchantDropInput, partnerKey: string): Promise<string>
  venueCode(flyerId: string, partnerKey: string): Promise<string | null>
  onShow(flyerId: string): void
}

const field = 'min-h-11 w-full rounded-lg border-2 border-ink/30 bg-transparent px-3'

// Partner Console: a demo merchant publishes a capacity-capped Flash Drop. Never part of consumer posting.
export function MerchantDropSheet({ mode, origin, onPublish, venueCode, onShow }: MerchantDropSheetProps) {
  const [title, setTitle] = useState('Slow Tuesday Flash Supper')
  const [merchantName, setMerchantName] = useState('Demo Kitchen')
  const [perkLabel, setPerkLabel] = useState('Free dessert with any entrée')
  const [capacity, setCapacity] = useState(12)
  const [minutes, setMinutes] = useState(90)
  const [vibe, setVibe] = useState<Vibe>('food')
  const [partnerKey, setPartnerKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [published, setPublished] = useState<{ id: string; code: string | null } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const id = await onPublish({ title: title.trim(), merchantName: merchantName.trim(), perkLabel: perkLabel.trim(), capacity, minutes, vibe, lat: origin.lat, lng: origin.lng }, partnerKey)
      setPublished({ id, code: await venueCode(id, partnerKey).catch(() => null) })
    } catch (err) {
      console.error('Flash Drop publish failed', err)
      setError('Could not publish the drop. Check the partner key.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Partner Console" className="mt-5 rounded-xl border-2 border-hot p-3 text-sm">
      <h3 className="font-display text-lg">Partner Console · Flash Drop</h3>
      <p className="text-xs text-ink/70">Demo merchant tools. Drops appear at your current map point with live seat counts.</p>
      <form onSubmit={submit} className="mt-2 grid gap-2">
        <input aria-label="Drop title" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        <input aria-label="Merchant name" required maxLength={60} value={merchantName} onChange={(e) => setMerchantName(e.target.value)} className={field} />
        <input aria-label="Perk" required maxLength={80} value={perkLabel} onChange={(e) => setPerkLabel(e.target.value)} className={field} />
        <div className="grid grid-cols-3 gap-2">
          <label className="grid text-xs">Seats
            <input type="number" min={1} max={500} value={capacity} onChange={(e) => setCapacity(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} className={field} />
          </label>
          <label className="grid text-xs">Minutes
            <input type="number" min={15} max={720} step={15} value={minutes} onChange={(e) => setMinutes(Math.max(15, Math.min(720, Number(e.target.value) || 15)))} className={field} />
          </label>
          <label className="grid text-xs">Vibe
            <select value={vibe} onChange={(e) => setVibe(e.target.value as Vibe)} className={field}>
              {VIBES.map((v) => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        </div>
        {mode === 'supabase' && (
          <input aria-label="Partner key" type="password" required value={partnerKey} onChange={(e) => setPartnerKey(e.target.value)} placeholder="Partner key" className={field} />
        )}
        <button type="submit" disabled={busy} className="min-h-11 rounded-lg bg-hot px-3 font-display text-ink disabled:opacity-60">
          {busy ? 'Publishing…' : 'Publish Flash Drop'}
        </button>
      </form>
      {error && <p role="alert" className="mt-1 text-hot">{error}</p>}
      {published && (
        <div role="status" className="mt-2">
          <p>Published. {published.code ? <>Venue code (rotates every 5 min): <span className="font-display text-lg">{published.code}</span></> : 'Venue code unavailable.'}</p>
          <button type="button" onClick={() => onShow(published.id)} className="mt-1 min-h-11 font-semibold underline">Show on map</button>
        </div>
      )}
    </section>
  )
}
