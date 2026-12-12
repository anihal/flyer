import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import type { LngLat } from '../lib/geo.ts'
import { VIBES } from '../lib/types.ts'
import type { NewFlyer, Vibe } from '../lib/types.ts'
import { windowFromPresets } from '../lib/postWindow.ts'

const MAX_PHOTO_BYTES = 5 * 1024 * 1024

type StartPreset = 'now' | '30m' | '1h' | '9pm'
type DurationPreset = 1 | 2 | 3 | 'late'
type LocationMode = 'me' | 'pick'

const STARTS: readonly { value: StartPreset; label: string }[] = [
  { value: 'now', label: 'Now' },
  { value: '30m', label: 'In 30 min' },
  { value: '1h', label: 'In 1 hr' },
  { value: '9pm', label: '9pm' },
]

const DURATIONS: readonly { value: DurationPreset; label: string }[] = [
  { value: 1, label: '1h' },
  { value: 2, label: '2h' },
  { value: 3, label: '3h' },
  { value: 'late', label: 'Late' },
]

const DEFAULT_VIBE: Vibe = VIBES.includes('party') ? 'party' : VIBES[0]

function chipClass(active: boolean): string {
  return `min-h-10 rounded-full border-2 border-ink px-3 text-sm font-semibold ${active ? 'bg-volt' : 'bg-transparent'}`
}

interface PostFlyerSheetProps {
  origin: LngLat
  picked: LngLat | null
  onStartPick(): void
  onSubmit(input: NewFlyer, photo?: File): Promise<void>
  onClose(): void
}

// The parent keeps this sheet mounted while the user picks on the map (hidden with a class), so form state survives.
export function PostFlyerSheet({ origin, picked, onStartPick, onSubmit, onClose }: PostFlyerSheetProps) {
  const [title, setTitle] = useState('')
  const [vibe, setVibe] = useState<Vibe>(DEFAULT_VIBE)
  const [start, setStart] = useState<StartPreset>('now')
  const [duration, setDuration] = useState<DurationPreset>(2)
  const [locMode, setLocMode] = useState<LocationMode>('me')
  const [photo, setPhoto] = useState<File | undefined>(undefined)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const needsPin = locMode === 'pick' && !picked
  const canSubmit = title.trim() !== '' && !posting && !needsPin

  function onPickOnMap() {
    setLocMode('pick')
    onStartPick()
  }

  function onPhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) {
      setPhoto(undefined)
      setPhotoError(null)
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      e.target.value = ''
      setPhoto(undefined)
      setPhotoError('Photo must be under 5 MB')
      return
    }
    setPhoto(file)
    setPhotoError(null)
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canSubmit) return
    const where = locMode === 'pick' && picked ? picked : origin
    const input: NewFlyer = {
      title: title.trim(),
      description: null,
      vibe,
      lat: where.lat,
      lng: where.lng,
      address: null,
      ...windowFromPresets(start, duration, new Date()),
      image_url: null,
    }
    setPosting(true)
    setError(null)
    try {
      // On success the parent closes the sheet, so there is nothing to reset here.
      await onSubmit(input, photo)
    } catch (err) {
      console.error('Post flyer failed', err)
      setError(err instanceof Error && err.message ? err.message : 'Could not post your flyer')
    } finally {
      setPosting(false)
    }
  }

  return (
    <section
      aria-label="Post a flyer"
      className="fixed inset-x-0 bottom-0 z-20 max-h-[85vh] animate-[sheet-up_220ms_ease-out] overflow-y-auto rounded-t-2xl bg-paper px-4 pt-4 text-ink shadow-2xl"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink/10 text-xl leading-none"
      >
        ×
      </button>

      <h2 className="pr-12 font-display text-2xl leading-tight">Drop a flyer</h2>

      <form onSubmit={handleSubmit} className="mt-3 flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          What's happening?
          <input
            type="text"
            required
            autoFocus
            maxLength={60}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-11 rounded-lg border-2 border-ink bg-transparent px-3 text-base font-normal"
          />
        </label>

        <fieldset>
          <legend className="text-sm font-semibold">Vibe</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {VIBES.map((v) => (
              <button key={v} type="button" aria-pressed={vibe === v} onClick={() => setVibe(v)} className={chipClass(vibe === v)}>
                {v}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">Starts</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {STARTS.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={start === s.value}
                onClick={() => setStart(s.value)}
                className={chipClass(start === s.value)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">How long</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d.value}
                type="button"
                aria-pressed={duration === d.value}
                onClick={() => setDuration(d.value)}
                className={chipClass(duration === d.value)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">Where</legend>
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" aria-pressed={locMode === 'me'} onClick={() => setLocMode('me')} className={chipClass(locMode === 'me')}>
              Use my location
            </button>
            <button type="button" aria-pressed={locMode === 'pick'} onClick={onPickOnMap} className={chipClass(locMode === 'pick')}>
              {locMode === 'pick' && picked ? 'Pinned ✓' : 'Pick on map'}
            </button>
          </div>
        </fieldset>

        <label className="flex flex-col gap-1 text-sm font-semibold">
          Photo (optional)
          <input type="file" accept="image/*" capture="environment" onChange={onPhotoChange} className="text-sm font-normal" />
          {photoError && (
            <span role="alert" className="font-normal text-hot">
              {photoError}
            </span>
          )}
        </label>

        {error && (
          <p role="alert" className="text-sm font-semibold text-hot">
            {error}
          </p>
        )}
        {needsPin && <p className="text-sm text-ink/70">Tap the map to pin it</p>}

        <button
          type="submit"
          disabled={!canSubmit}
          className="min-h-11 w-full rounded-lg bg-hot px-4 font-display text-ink disabled:opacity-60"
        >
          {posting ? 'Posting…' : 'Drop it'}
        </button>
      </form>
    </section>
  )
}
