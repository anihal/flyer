import type { BiltItemType } from '../lib/bilt.ts'

interface DemoCheckoutSheetProps {
  itemType: BiltItemType
  title: string
  onContinue(): void
}

// Shows the state a paid Bilt Checkout return would reach. Bilt's hosted staging page needs a password,
// so the demo skips it. Flyer styling only, never Bilt branding.
export function DemoCheckoutSheet({ itemType, title, onContinue }: DemoCheckoutSheetProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 sm:items-center">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-checkout-title"
        className="w-full max-w-md animate-[sheet-up_220ms_ease-out] rounded-t-2xl bg-paper p-4 text-ink shadow-2xl sm:rounded-2xl"
      >
        <p className="w-fit rounded-lg bg-hot px-3 py-1 text-xs font-semibold uppercase tracking-wide text-paper">
          Demo · No real payment
        </p>
        <h2 id="demo-checkout-title" className="mt-3 font-display text-2xl">Payment successful ✓</h2>
        <p className="mt-1 text-sm text-ink/70">
          This is what you see after a paid Bilt Checkout. The hosted staging page needs a password we don’t have, so the demo skips it.
        </p>

        <div className="mt-4 rounded-xl border-2 border-dashed border-ink/40 p-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-ink/60">{itemType === 'drop' ? 'Drop claimed' : 'Crawl Pass'}</p>
              <p className="truncate font-display text-lg">{title}</p>
            </div>
            <p className="shrink-0 font-display text-lg">$1.00</p>
          </div>
          <p className="mt-2 text-xs text-ink/60">
            {itemType === 'drop' ? 'Next: you are marked Going.' : 'Next: you join every stop on the crawl.'}
          </p>
        </div>

        <button type="button" onClick={onContinue} className="mt-4 min-h-11 w-full rounded-lg bg-ink px-4 font-display text-volt">
          Back to Flyer
        </button>
      </section>
    </div>
  )
}
