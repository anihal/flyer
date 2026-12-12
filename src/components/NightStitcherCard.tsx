import { isDemoPartner } from '../data/demoPartners.ts'
import type { StitchedNight } from '../lib/nightStitcher.ts'

interface NightStitcherCardProps {
  night: StitchedNight
  planned: boolean
  going: boolean
  onAction(): void
}

export function NightStitcherCard({ night, planned, going, onAction }: NightStitcherCardProps) {
  const { partner, leg } = night
  const demo = isDemoPartner(partner)
  return (
    <section
      aria-label="Night-Out Stitcher"
      className={`mt-4 rounded-xl border-2 p-3 text-sm break-words ${going ? 'border-hot bg-hot/10' : 'border-ink/30'}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-lg">Make it a night</h3>
        <span className="text-xs text-ink/70">{demo ? 'Demo pairing' : 'Bilt dining'}</span>
      </div>
      <ol className="mt-1 space-y-1">
        <li><span className="font-semibold">{leg === 'pre' ? night.partnerTimeLabel : night.flyerTimeLabel}</span> · {leg === 'pre' ? partner.name : 'this event'}</li>
        <li><span className="font-semibold">{leg === 'pre' ? night.flyerTimeLabel : night.partnerTimeLabel}</span> · {leg === 'pre' ? 'this event' : partner.name}</li>
      </ol>
      {partner.offer && <p className="mt-1 text-hot">{partner.offer}</p>}
      {night.suggestLyft && <p className="mt-1 text-ink/70">More than a 15-minute walk. Consider a ride.</p>}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          aria-pressed={going ? undefined : planned}
          onClick={onAction}
          className="min-h-11 flex-1 rounded-lg bg-ink px-3 font-display text-paper aria-pressed:bg-volt aria-pressed:text-ink"
        >
          {going ? 'View tonight’s plan →' : planned ? 'In my night ✓' : 'Add to my night'}
        </button>
        {!demo && (
          <a href={partner.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center rounded-lg border-2 border-ink px-3 font-display">
            {partner.name} ↗
          </a>
        )}
      </div>
    </section>
  )
}
