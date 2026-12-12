export interface RawEvent {
  sourceName: string
  externalId: string
  title: string
  description: string | null
  startsAt: string // Sources convert local times to ISO 8601 UTC.
  endsAt: string | null // Normalization assumes three hours when absent.
  lat: number | null
  lng: number | null
  address: string | null
  url: string // Stable, unique event URL for flyers.source_url.
  imageUrl: string | null
  categoryHint: string | null
}

export interface EventSource {
  readonly name: string
  fetchEvents(now: Date, limit: number): Promise<RawEvent[]>
}
