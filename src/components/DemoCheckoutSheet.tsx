import type { BiltItemType } from '../lib/bilt.ts'
import { PassTicket } from './PassTicket.tsx'

interface DemoCheckoutSheetProps {
  itemType: BiltItemType
  itemId: string
  title: string
  onContinue(): void
}

// With ?checkout=demo, stands in for the state a paid Bilt Checkout return reaches, because the hosted
// staging page needs a password. Flyer styling only, never Bilt branding.
export function DemoCheckoutSheet({ itemType, itemId, title, onContinue }: DemoCheckoutSheetProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/70 sm:items-center">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-checkout-title"
        style={{ paddingBottom: 'max(var(--sheet-bottom, 16px), env(safe-area-inset-bottom))' }}
        className="max-h-dvh w-full max-w-md overflow-y-auto animate-[sheet-up_220ms_ease-out] rounded-t-2xl bg-paper p-4 text-ink shadow-2xl sm:rounded-2xl"
      >
        <h2 id="demo-checkout-title" className="font-display text-2xl">Payment successful ✓</h2>
        <p className="mt-1 text-sm text-ink/70">
          {itemType === 'drop'
            ? 'Your Drop is claimed and you are on the list. Your pass is saved on the event.'
            : 'Your Crawl Pass covers every stop on the route. Your pass is saved on each stop.'}
        </p>
        <div className="mt-4">
          <PassTicket itemType={itemType} itemId={itemId} title={title} />
        </div>
        <p className="text-right font-display text-lg">$1.00</p>
        <button type="button" onClick={onContinue} className="mt-3 min-h-11 w-full rounded-lg bg-ink px-4 font-display text-volt">
          Back to Flyer
        </button>
      </section>
    </div>
  )
}
