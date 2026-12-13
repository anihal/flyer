export function ClubPreview({ owner }: { owner: boolean }) {
  return (
    <section aria-label="DJ D-Sol club preview" className="mt-3 rounded-xl bg-ink p-4 text-sm text-paper">
      <p className="text-xs font-semibold text-volt">Whop · {owner ? 'Attendee preview' : 'Demo preview'}</p>
      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2">
        <h3 className="font-display text-lg">Afterglow Club</h3>
        <span className="font-bold">$5/month</span>
      </div>
      <p className="mt-1">Exclusive sets, special offers and presale access.</p>
      <details className="mt-3 border-t border-paper/25">
        <summary className="min-h-11 cursor-pointer py-3 font-semibold text-volt">Preview member perks</summary>
        <ul className="list-disc space-y-2 pl-5">
          <li>Hear the Afterglow closing mix in the club archive.</li>
          <li>Get 10% off a limited vinyl release.</li>
          <li>Shop Blue Hour tickets a day before public sales.</li>
        </ul>
      </details>
      <p className="mt-2 text-xs text-paper/80">Membership is optional and separate from admission. This preview won’t subscribe or charge you.</p>
    </section>
  )
}
