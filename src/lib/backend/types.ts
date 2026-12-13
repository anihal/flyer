import type { Crawl, CrawlStop, Flyer, InviteOutcome, NewFlyer, ReferralSummary, Rsvp, RsvpStatus, User } from '../types.ts'

export type GoingVisit = Pick<Flyer, 'starts_at' | 'lat' | 'lng'>
export type BackendEvent = { kind: 'rsvps' } | { kind: 'flyers' } | { kind: 'crawls' }
export interface Backend {
  crew?: {
    eligible: readonly string[]
    list(): import('../demoCrew.ts').CrewInvite[]
    invite(ids: string[]): void
    answer(id: string, accept: boolean): void
  }
  readonly rehearsal?: boolean
  readonly rehearsalAt?: number
  readonly mode: 'local' | 'supabase'
  auth?: {
    persona(): Promise<'tony' | 'dj' | undefined>
    isGuest(): Promise<boolean>
    isAnonymous(): Promise<boolean>
    signIn(email: string, password: string): Promise<void>
    signUp(email: string, password: string): Promise<'signed-in' | 'confirm'>
    signOut(): Promise<void>
    onChange(listener: () => void): () => void
  }
  me(): Promise<User>
  setDisplayName(name: string): Promise<User>
  listUsers(): Promise<User[]>
  listFriendIds(): Promise<string[]>
  listActiveFlyers(now: Date): Promise<Flyer[]> // ends_at > now
  listHosted(): Promise<Flyer[]>
  editFlyer(id: string, input: NewFlyer, photo?: File): Promise<Flyer>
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
  // Supabase session token for authenticated function calls (Vinyl Club). Absent in local mode.
  accessToken?(): Promise<string | null>
}
