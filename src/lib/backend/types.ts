import type { Crawl, CrawlStop, Flyer, NewFlyer, Rsvp, RsvpStatus, User } from '../types.ts'

export type GoingVisit = Pick<Flyer, 'starts_at' | 'lat' | 'lng'>
export type BackendEvent = { kind: 'rsvps' } | { kind: 'flyers' } | { kind: 'crawls' }
export interface Backend {
  readonly mode: 'local' | 'supabase'
  me(): Promise<User> // supabase: anonymous sign-in on first call
  setDisplayName(name: string): Promise<User>
  listUsers(): Promise<User[]>
  listFriendIds(): Promise<string[]>
  listActiveFlyers(now: Date): Promise<Flyer[]> // ends_at > now
  createFlyer(input: NewFlyer, photo?: File): Promise<Flyer>
  listRsvps(): Promise<Rsvp[]> // rsvps on active flyers + all of mine
  listMyGoingVisits(): Promise<GoingVisit[]>
  listMyGoingNights(): Promise<string[]> // nightKey of each flyer I am 'going' to, ended ones included
  setRsvp(flyerId: string, status: RsvpStatus | null): Promise<void> // null removes
  listCrawls(): Promise<{ crawls: Crawl[]; stops: CrawlStop[] }>
  joinCrawl(crawlId: string): Promise<void>
  subscribe(onEvent: (e: BackendEvent) => void): () => void
}
