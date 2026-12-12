import type { Crawl, CrawlStop, DropInventory, Flyer, InviteOutcome, NewFlyer, PresenceProof, ReferralSummary, Rsvp, RsvpStatus, User } from '../types.ts'
import type { ClaimOutcome, MerchantDropInput, PresenceOutcome } from '../localYield.ts'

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
  // Null means unavailable. An empty summary list means the caller has no credits.
  createInvite(flyerId: string): Promise<string | null>
  acceptInvite(flyerId: string, code: string): Promise<InviteOutcome>
  listMyReferrals(): Promise<ReferralSummary[] | null>
  simulateGuest?(flyerId: string, action: 'add' | 'undo'): Promise<InviteOutcome>
  listCrawls(): Promise<{ crawls: Crawl[]; stops: CrawlStop[] }>
  joinCrawl(crawlId: string): Promise<void>
  subscribe(onEvent: (e: BackendEvent) => void): () => void
  // S6 yield and presence. Optional, and empty when migration 0003 is missing.
  listDropInventory?(): Promise<DropInventory[]>
  listPresence?(): Promise<PresenceProof[]>
  subscribeYield?(onChange: () => void): () => void
  publishMerchantDrop?(input: MerchantDropInput, partnerKey?: string): Promise<string>
  venueCode?(flyerId: string, partnerKey?: string): Promise<string | null>
  checkIn?(flyerId: string, code: string): Promise<PresenceOutcome | 'unavailable'>
  accessToken?(): Promise<string | null>
  // Local mode only: explicit simulations, never shown in Supabase mode.
  claimDropLocally?(flyerId: string): Promise<ClaimOutcome>
  reverseDropLocally?(flyerId: string): Promise<boolean>
  simulateCardSwipe?(flyerId: string): Promise<PresenceOutcome>
}
