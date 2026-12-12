import type { BiltItemType } from '../lib/bilt.ts'
import { PASS_GRID, passCode, passPattern } from '../lib/passCode.ts'

interface PassTicketProps {
  itemType: BiltItemType
  // The purchased item: the Drop's flyer or the crawl. Every stop of one crawl shares its pass.
  itemId: string
  title: string
}

export function PassTicket({ itemType, itemId, title }: PassTicketProps) {
  const seed = `${itemType}:${itemId}`
  const cells = passPattern(seed)
  return (
    <section aria-label="Your pass" className="mb-2 flex items-center gap-3 rounded-xl border-2 border-dashed border-ink/40 bg-paper p-3 text-ink">
      <svg viewBox={`-1 -1 ${PASS_GRID + 2} ${PASS_GRID + 2}`} className="h-20 w-20 shrink-0 rounded bg-white" role="img" aria-label="Pass QR code" shapeRendering="crispEdges">
        {cells.flatMap((row, r) => row.map((dark, c) => (dark ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111" /> : null)))}
      </svg>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-hot">{itemType === 'drop' ? 'Bilt Drop · Paid' : 'Crawl Pass · Paid'}</p>
        <p className="truncate font-display text-lg">{title}</p>
        <p className="font-mono text-sm text-ink/70">{passCode(seed)}</p>
        <p className="text-xs text-ink/60">Show this at the door</p>
      </div>
    </section>
  )
}
