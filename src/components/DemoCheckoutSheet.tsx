import type { BiltItemType, DemoCheckoutSession } from '../lib/bilt.ts'

interface DemoCheckoutSheetProps {
  itemType: BiltItemType
  title: string
  // Null while the staging session is being created.
  session: DemoCheckoutSession | null
  onComplete(): void
  onCancel(): void
}

// Stands in for Bilt's hosted staging page, which needs a password. Flyer styling only, never Bilt branding.
export function DemoCheckoutSheet({ itemType, title, session, onComplete, onCancel }: DemoCheckoutSheetProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 sm:items-center">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-checkout-title"
        className="w-full max-w-md animate-[sheet-up_220ms_ease-out] rounded-t-2xl bg-paper p-4 text-ink shadow-2xl sm:rounded-2xl"
      >
        <p className="w-fit rounded-lg bg-hot px-3 py-1 text-xs font-semibold uppercase tracking-wide text-paper">
          Simulated checkout · Staging demo · No payment
        </p>
        <h2 id="demo-checkout-title" className="mt-3 font-display text-2xl">Checkout preview</h2>
        <p className="mt-1 text-sm text-ink/70">
          Bilt’s hosted staging page needs a password we don’t have, so Flyer simulates this step. No card is charged and no points move.
        </p>

        <div className="mt-4 rounded-xl border-2 border-dashed border-ink/40 p-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-ink/60">{itemType === 'drop' ? 'Drop claim' : 'Crawl Pass'}</p>
              <p className="truncate font-display text-lg">{title}</p>
            </div>
            <p className="shrink-0 font-display text-lg">$1.00</p>
          </div>
          <p className="mt-2 text-xs text-ink/60">Staging test price</p>
        </div>

        <p className="mt-3 break-all text-xs text-ink/70" aria-live="polite">
          {session === null
            ? 'Creating staging session…'
            : session.staging
              ? `Bilt staging session created · ${session.sessionId}`
              : 'Staging unavailable · Local demo session'}
        </p>

        <button
          type="button"
          onClick={onComplete}
          disabled={session === null}
          className={`mt-4 min-h-11 w-full rounded-lg bg-ink px-4 font-display text-volt ${session === null ? 'opacity-60' : ''}`}
        >
          Complete simulated payment
        </button>
        <button type="button" onClick={onCancel} className="mt-2 min-h-11 w-full rounded-lg px-4 font-display text-ink/80">
          Cancel
        </button>
      </section>
    </div>
  )
}
