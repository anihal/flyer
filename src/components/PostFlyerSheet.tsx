import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { FALLBACK_LOCATION, type LngLat } from '../lib/geo.ts'
import { exactSchedule, nyInput } from '../lib/postSchedule.ts'
import { windowFromPresets } from '../lib/postWindow.ts'
import { VIBES } from '../lib/types.ts'
import type { Flyer, NewFlyer, Vibe } from '../lib/types.ts'

interface PostFlyerSheetProps {
  rehearsalAt?: number
  origin: LngLat
  picked: LngLat | null
  initial?: Flyer
  canOfferClub?: boolean
  clubEnabled?: boolean
  onStartPick(): void
  onSubmit(input: NewFlyer, photo?: File, offerClub?: boolean): Promise<void>
  onClose(): void
}

const STARTS = ['now', '30m', '1h', '9pm'] as const
const DURATIONS = [1, 2, 3, 'late'] as const
const CHIP = 'min-h-10 rounded-full border border-ink/20 px-2 text-sm font-semibold aria-pressed:bg-ink aria-pressed:text-volt'
const LEGEND = 'mb-1.5 text-xs font-bold uppercase tracking-wider text-ink/70'

const FIELD = 'min-h-11 min-w-0 w-full rounded-lg border border-ink/25 px-3 text-base'

export function PostFlyerSheet({
  rehearsalAt, origin, picked, initial, canOfferClub, clubEnabled, onStartPick, onSubmit, onClose,
}: PostFlyerSheetProps) {
  const heading = initial ? 'Edit flyer' : 'Post a flyer'
  const [address, setAddress] = useState(initial?.address ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [offerClub, setOfferClub] = useState(!!clubEnabled)
  const [exact, setExact] = useState(!!initial)
  const [dates] = useState(() => initial ?? windowFromPresets('now', 2, new Date(rehearsalAt ?? Date.now())))
  const [from, setFrom] = useState(() => nyInput(dates.starts_at))
  const [to, setTo] = useState(() => nyInput(dates.ends_at))
  const [title, setTitle] = useState(initial?.title ?? '')
  const [vibe, setVibe] = useState<Vibe>(initial?.vibe ?? VIBES[0])
  const [start, setStart] = useState<(typeof STARTS)[number]>('now')
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>(2)
  // Returning to GPS discards only this pin. A new tap selects the next pin automatically.
  const [discarded, setDiscarded] = useState<LngLat | null>(null)
  const [useGps, setUseGps] = useState(!initial)
  const pin = picked === discarded ? null : picked
  const location = pin ?? (useGps ? origin : initial) ?? origin
  const [photo, setPhoto] = useState<File>()
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const tooLarge = photo && photo.size > 5 * 1024 * 1024
  const disabled = posting || !title.trim() || tooLarge

  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    // The form stays mounted but hidden while the map handles Escape.
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !posting && form.current?.getClientRects().length) onClose()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [onClose, posting])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const schedule = exact ? exactSchedule(from, to, new Date(rehearsalAt ?? Date.now()), initial) : windowFromPresets(start, duration, new Date(rehearsalAt ?? Date.now()))
    if (typeof schedule === 'string') {
      setError(schedule)
      return
    }
    setPosting(true)
    setError('')
    try {
      await onSubmit({
        title: title.trim(),
        vibe,
        lat: location.lat,
        lng: location.lng,
        ...schedule,
        description: description.trim() || null,
        address: address.trim() || null,
        image_url: initial?.image_url ?? null,
      }, photo, canOfferClub ? offerClub : undefined)
    } catch {
      setError('Couldn’t save your flyer. Try again.')
      setPosting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-ink/50 lg:items-center">
      <form
        ref={form}
        aria-label={heading}
        onSubmit={submit}
        className="max-h-[95dvh] w-full max-w-lg animate-[sheet-up_220ms_ease-out] overflow-y-auto rounded-t-2xl bg-paper px-4 pt-3 text-ink shadow-2xl lg:animate-none lg:rounded-2xl lg:px-6 lg:pt-5"
        style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
      >
        <fieldset disabled={posting} className="min-w-0 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">{heading}</h2>
            <button type="button" aria-label="Close" onClick={onClose} className="size-11 rounded-full bg-ink/10 text-xl">
              ×
            </button>
          </div>
          <input
            aria-label="Title"
            placeholder="What’s happening?"
            required
            autoFocus
            maxLength={60}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="min-h-12 w-full rounded-lg border-2 border-ink/20 px-3 font-display text-lg focus:border-ink focus:outline-none"
          />
          <input aria-label="Venue and address" placeholder="Venue and street address" maxLength={200}
            value={address} onChange={event => setAddress(event.target.value)} className={FIELD} />
          <textarea aria-label="Description" placeholder="What should guests know?" maxLength={1500} rows={2}
            value={description} onChange={event => setDescription(event.target.value)} className={FIELD + ' py-2'} />
          <fieldset>
            <legend className={LEGEND}>Vibe</legend>
            <div className="grid grid-cols-3 gap-1.5">
              {VIBES.map((value) => (
                <button key={value} type="button" aria-pressed={value === vibe} onClick={() => setVibe(value)} className={CHIP}>
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" aria-pressed={!exact} onClick={() => setExact(false)} className={CHIP}>Quick times</button>
            <button type="button" aria-pressed={exact} onClick={() => setExact(true)} className={CHIP}>Exact dates</button>
          </div>
          {exact ? (
            <fieldset className="min-w-0 space-y-2">
              <legend className={LEGEND}>New York time</legend>
              <label className="block text-sm font-semibold">Starts
                <input required type="datetime-local" value={from} onChange={event => setFrom(event.target.value)} className={FIELD} />
              </label>
              <label className="block text-sm font-semibold">Ends
                <input required type="datetime-local" value={to} onChange={event => setTo(event.target.value)} className={FIELD} />
              </label>
            </fieldset>
          ) : (
            <>
              <fieldset>
                <legend className={LEGEND}>Starts</legend>
                <div className="grid grid-cols-4 gap-1.5">
                  {STARTS.map((value) => (
                    <button key={value} type="button" aria-pressed={value === start} onClick={() => setStart(value)} className={CHIP}>
                      {value === 'now' ? 'Now' : value === '9pm' ? '9pm ET' : 'In ' + value}
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className={LEGEND}>Duration</legend>
                <div className="grid grid-cols-4 gap-1.5">
                  {DURATIONS.map((value) => (
                    <button key={value} type="button" aria-pressed={value === duration} onClick={() => setDuration(value)} className={CHIP}>
                      {value === 'late' ? 'Till 4am' : value + 'h'}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          <fieldset>
            <legend className={LEGEND}>Location</legend>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" aria-pressed={!pin && useGps} onClick={() => { setDiscarded(picked); setUseGps(true) }} className={CHIP}>
                Use my location
              </button>
              <button type="button" aria-pressed={!!pin || !useGps} onClick={onStartPick} className={CHIP}>
                {pin ? 'Pinned ✓' : useGps ? 'Pick on map' : 'Move saved pin'}
              </button>
            </div>
            {!pin && useGps && origin === FALLBACK_LOCATION && (
              <p className="mt-1 text-xs text-ink/70">Using Midtown until GPS is available.</p>
            )}
          </fieldset>
          <div className="flex items-center gap-2">
            <label className="min-w-0 flex-1 cursor-pointer truncate rounded-lg border border-dashed border-ink/40 px-3 py-3 text-center text-sm font-semibold focus-within:outline-2">
              {photo?.name ?? (initial?.image_url ? 'Replace photo' : '+ Add photo (optional)')}
              <input
                key={photo ? 'selected' : 'empty'}
                type="file"
                aria-label="Photo"
                accept="image/*"
                className="sr-only"
                onChange={(event) => setPhoto(event.target.files?.[0])}
              />
            </label>
            {photo && (
              <button type="button" aria-label="Remove photo" onClick={() => setPhoto(undefined)} className="size-11 rounded-full bg-ink/10 text-xl">
                ×
              </button>
            )}
          </div>
          {canOfferClub && (
            <label className="flex items-start gap-3 rounded-lg border border-ink/20 p-3 text-sm">
              <input type="checkbox" checked={offerClub} onChange={event => setOfferClub(event.target.checked)} className="size-5 shrink-0" />
              <span><strong>Offer Afterglow Club · $5/month</strong>
                <span className="block">Whop demo · Presales, special offers and exclusive sets.</span>
              </span>
            </label>
          )}
          {(tooLarge || error) && (
            <p role="alert" className="text-sm font-semibold text-red-800">
              {tooLarge ? 'Choose a photo up to 5 MB or remove it.' : error}
            </p>
          )}
          <button type="submit" disabled={disabled} className="min-h-12 w-full rounded-full bg-hot font-display text-lg disabled:opacity-50">
            {posting ? 'Saving…' : initial ? 'Save changes' : 'Drop it'}
          </button>
        </fieldset>
      </form>
    </div>
  )
}
