// Deterministic demo data. All names are invented. Addresses are real street corners.
import type { Crawl, CrawlStop, Flyer, Friendship, Rsvp, RsvpStatus, User, Vibe } from '../lib/types.ts'
import { nightKey, nyDateParts } from '../lib/time.ts'

export interface SeedData {
  users: User[]
  flyers: Flyer[]
  rsvps: Rsvp[]
  friendships: Friendship[]
  crawls: Crawl[]
  crawlStops: CrawlStop[]
}

const MIN = 60_000
const HOUR = 60 * MIN
const FIFTEEN_MIN = 15 * MIN

const KIND_USER = '01'
const KIND_FLYER = '02'
const KIND_CRAWL = '03'

// Valid UUID v4 shape (version 4, variant 8) so Postgres uuid columns accept it.
function seedId(kindHex: string, n: number): string {
  return `00000000-0000-4000-8000-${kindHex}${String(n).padStart(10, '0')}`
}

const USER_NAMES = [
  'You',
  'Maya Lindqvist',
  'Theo Marchetti',
  'Priya Raman',
  'Jonah Whitfield',
  'Camila Duarte',
  'Ezra Kowalski',
  'Noor Haddad',
]

export const SEED_USER_IDS: readonly string[] = USER_NAMES.map((_, i) => seedId(KIND_USER, i + 1))
export const DEMO_ME_ID: string = SEED_USER_IDS[0]

// Row: title, vibe, lat, lng, address, start (min from now), end (min from now), description, boosted.
type Row = readonly [string, Vibe, number, number, string, number, number, string, boolean]

// Indexes 0-5 are Lower East Side stops used by the crawls. Indexes 17-29 form the
// Midtown/Chelsea/Flatiron cluster inside the walking radius of FALLBACK_LOCATION.
const ACTIVE_ROWS: readonly Row[] = [
  ['Rooftop Vinyl Night', 'music', 40.722, -73.9884, 'Orchard St & Rivington St', -60, 180, 'Crate diggers spin soul and disco on the roof.', false],
  ['Basement Comedy Slam', 'comedy', 40.7216, -73.9877, 'Ludlow St & Stanton St', -45, 120, 'Eight comics, five minutes each, one loud room.', false],
  ['Dumpling Pop-Up Counter', 'food', 40.7186, -73.9882, 'Essex St & Delancey St', -90, 150, 'Hand-folded dumplings until the dough runs out.', false],
  ['Neon Mezcal Hour', 'drinks', 40.7203, -73.984, 'Clinton St & Rivington St', 20, 200, 'Smoky flights and half-price pours under neon.', false],
  ['Zine Swap and Screenprint', 'art', 40.7225, -73.9895, 'Allen St & Stanton St', 40, 190, 'Trade zines and print your own tote bag.', false],
  ['Dive Bar Disco', 'party', 40.7211, -73.9869, 'Ludlow St & Delancey St', 120, 330, 'Mirror ball, cheap beer, no cover before midnight.', false],
  ['Open Mic Poetry Night', 'art', 40.7284, -73.9876, 'St Marks Pl & 2nd Ave', -75, 105, 'Three minutes at the mic. Snaps only.', false],
  ['Courtyard Cinema Club', 'outdoors', 40.727, -73.9806, 'Avenue A & E 7th St', 30, 170, 'Cult shorts on a bedsheet screen. Bring a blanket.', false],
  ['Late Night Ramen Social', 'food', 40.7285, -73.984, '1st Ave & E 10th St', 100, 230, 'Shared tables and bottomless broth.', false],
  ['Jazz Cellar Quartet', 'music', 40.7316, -74.003, 'Bleecker St & 7th Ave S', -100, 140, 'Standards and slow burners in a brick cellar.', false],
  ['Wine and Cheese Walk-In', 'drinks', 40.7335, -74.0045, 'Christopher St & Greenwich St', 50, 210, 'Drop in for a pour and a cheese plate.', false],
  ['Chess in the Park', 'outdoors', 40.7322, -74.0001, 'W 4th St & 6th Ave', -50, 70, 'Pick a table and challenge a stranger.', false],
  ['Friday Sample Sale', 'shopping', 40.724, -73.9988, 'Prince St & Mercer St', -120, 60, 'Up to 70 percent off studio overstock.', true],
  ['Gallery Opening: Soft Machines', 'art', 40.7254, -74.0036, 'Spring St & Thompson St', 55, 175, 'Kinetic sculpture and free prosecco.', false],
  ['Warehouse Techno Session', 'party', 40.7236, -73.9626, 'Kent Ave & N 3rd St', -30, 240, 'Four rooms, one sound system, no phones.', true],
  ['Vintage Market After Dark', 'shopping', 40.7186, -73.9573, 'Bedford Ave & N 7th St', 90, 240, 'Racks of jackets and records under string lights.', false],
  ['Bedford Open Jam', 'music', 40.7208, -73.9576, 'Wythe Ave & N 8th St', 15, 135, 'House band, open stage, bring your instrument.', false],
  ['Pub Trivia Showdown', 'drinks', 40.7503, -73.991, '7th Ave & W 33rd St', -40, 140, 'Teams of six. Winners drink free.', false],
  ['K-Town Karaoke Bash', 'party', 40.7476, -73.986, 'W 32nd St & 5th Ave', -90, 210, 'Private rooms and a shared main stage.', true],
  ['Food Truck Rally', 'food', 40.7497, -73.988, '6th Ave & W 34th St', -60, 120, 'Twelve trucks in one lot.', false],
  ['Skate Social', 'outdoors', 40.7536, -73.9832, '6th Ave & W 42nd St', -30, 150, 'Lap the rink with a hot cider in hand.', false],
  ['Craft Beer Tasting', 'drinks', 40.7442, -73.9988, '8th Ave & W 23rd St', 25, 145, 'Six small-batch taps from invented breweries.', false],
  ['Stand-Up Showcase', 'comedy', 40.741, -73.9897, '5th Ave & W 23rd St', -45, 135, 'Rising comics and one surprise headliner.', false],
  ['Holiday Pop-Up Stalls', 'popup', 40.7439, -73.9877, 'Madison Ave & E 26th St', -100, 100, 'Handmade gifts from forty local makers.', false],
  ['Acoustic Set on the Avenue', 'music', 40.7421, -73.9866, 'Park Ave S & E 24th St', 35, 155, 'Two guitars and a cello in a glass lobby.', false],
  ['Midnight Slice and Spritz', 'food', 40.7566, -73.9932, '8th Ave & W 38th St', 15, 165, 'Thin-crust slices and a spritz for five dollars.', true],
  ['Rooftop Countdown Party', 'party', 40.758, -73.9855, 'W 44th St & 7th Ave', 120, 300, 'Skyline views and a live DJ.', false],
  ['Chelsea Gallery Late Hours', 'art', 40.7462, -73.995, 'W 27th St & 7th Ave', 100, 240, 'Three galleries stay open late with free entry.', false],
  ['Garment Row Pop-Up Showroom', 'popup', 40.751, -73.9875, 'Broadway & W 36th St', 150, 270, 'Prototype jackets and shoes before launch.', false],
  ['Late Set Comedy Cellar', 'comedy', 40.7525, -73.9935, 'W 35th St & 8th Ave', 180, 300, 'Midnight sets from road-tested comics.', false],
]

// Past rows, one per previous night: title, vibe, lat, lng, address, description.
const PAST_ROWS = [
  ['Block Party on 34th', 'party', 40.7497, -73.988, '6th Ave & W 34th St', 'Street party with two DJs.'],
  ['Basement Blues Night', 'music', 40.7442, -73.9988, '8th Ave & W 23rd St', 'Slide guitar and cheap whiskey.'],
  ['Speakeasy Tasting Table', 'drinks', 40.741, -73.9897, '5th Ave & W 23rd St', 'Five cocktails behind an unmarked door.'],
] as const

// Friend index into USER_NAMES -> flyer index -> status. Friends are users 1-5.
// Rows: user index, flyer index, status, minutes before now that the RSVP was made.
type RsvpRow = readonly [number, number, RsvpStatus, number]
const RSVP_ROWS: readonly RsvpRow[] = [
  [1, 17, 'going', 55],
  [1, 18, 'going', 90],
  [1, 22, 'going', 20],
  [2, 18, 'going', 80],
  [2, 19, 'going', 45],
  [2, 20, 'interested', 30],
  [3, 0, 'going', 120],
  [3, 1, 'going', 70],
  [3, 14, 'interested', 15],
  [4, 14, 'going', 60],
  [4, 9, 'going', 100],
  [4, 21, 'interested', 10],
  [5, 12, 'going', 85],
  [5, 23, 'going', 40],
  [5, 24, 'interested', 25],
  [6, 14, 'going', 50],
  [6, 2, 'going', 95],
  [6, 25, 'interested', 5],
  [7, 18, 'going', 65],
  [7, 6, 'going', 35],
  [0, 21, 'interested', 12],
  [0, 24, 'interested', 8],
]

// Crawl title, then indexes into ACTIVE_ROWS. Stops are close together on the LES.
const CRAWL_ROWS: readonly (readonly [string, readonly number[]])[] = [
  ['Lower East Side Starter Crawl', [0, 1, 2]],
  ['Late LES Wind-Down', [3, 4, 5]],
]
const CRAWL_STEP_MIN = 45
const CRAWL_FIRST_ETA_MIN = 30

function floorToQuarter(d: Date): number {
  return Math.floor(d.getTime() / FIFTEEN_MIN) * FIFTEEN_MIN
}

// A fixed -05:00 is wrong during daylight time. Try EDT then EST and keep the offset
// whose result reads 9pm in New York.
function ninePmEt(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day, 21)
  for (const offsetHours of [4, 5]) {
    const candidate = new Date(guess + offsetHours * HOUR)
    const parts = nyDateParts(candidate)
    if (parts.hour === 21 && parts.day === day) return candidate
  }
  throw new Error(`No 9pm ET instant for ${year}-${month}-${day}`)
}

// Date.UTC handles month and year rollover when the day goes back.
function ninePmEtDaysBefore(tonightKey: string, daysBack: number): Date {
  const [y, m, d] = tonightKey.split('-').map(Number)
  const back = new Date(Date.UTC(y, m - 1, d - daysBack))
  return ninePmEt(back.getUTCFullYear(), back.getUTCMonth() + 1, back.getUTCDate())
}

function buildUsers(): User[] {
  return USER_NAMES.map((name, i) => ({ id: SEED_USER_IDS[i], name, avatar_url: null }))
}

function buildActiveFlyers(base: number): Flyer[] {
  return ACTIVE_ROWS.map((row, i) => {
    const [title, vibe, lat, lng, address, startMin, endMin, description, boosted] = row
    // Every fifth flyer imitates a web-scraped listing. The rest come from users.
    const fromWeb = i % 5 === 4
    return {
      id: seedId(KIND_FLYER, i + 1),
      title,
      description,
      vibe,
      lat,
      lng,
      address,
      starts_at: new Date(base + startMin * MIN).toISOString(),
      ends_at: new Date(base + endMin * MIN).toISOString(),
      image_url: null,
      source: fromWeb ? 'web' : 'user',
      source_url: fromWeb ? `https://example.com/events/seed-${i + 1}` : null,
      created_by: fromWeb ? null : SEED_USER_IDS[1 + (i % (SEED_USER_IDS.length - 1))],
      boosted,
    }
  })
}

function buildPastFlyers(now: Date): Flyer[] {
  const tonight = nightKey(now)
  return PAST_ROWS.map((row, i) => {
    const [title, vibe, lat, lng, address, description] = row
    const start = ninePmEtDaysBefore(tonight, i + 1)
    return {
      id: seedId(KIND_FLYER, ACTIVE_ROWS.length + i + 1),
      title,
      description,
      vibe,
      lat,
      lng,
      address,
      starts_at: start.toISOString(),
      // Three hours after 9pm, so each one has ended by the next evening.
      ends_at: new Date(start.getTime() + 3 * HOUR).toISOString(),
      image_url: null,
      source: 'user',
      source_url: null,
      created_by: SEED_USER_IDS[1 + i],
      boosted: false,
    }
  })
}

function buildRsvps(base: number, active: Flyer[], past: Flyer[]): Rsvp[] {
  const rsvps: Rsvp[] = RSVP_ROWS.map(([u, f, status, agoMin]) => ({
    user_id: SEED_USER_IDS[u],
    flyer_id: active[f].id,
    status,
    created_at: new Date(base - agoMin * MIN).toISOString(),
  }))
  // The demo user went out on each previous night, which gives a streak of 3.
  for (const flyer of past) {
    rsvps.push({
      user_id: DEMO_ME_ID,
      flyer_id: flyer.id,
      status: 'going',
      created_at: new Date(Date.parse(flyer.starts_at) - 2 * HOUR).toISOString(),
    })
  }
  return rsvps
}

function buildFriendships(): Friendship[] {
  const friendships: Friendship[] = []
  // Store both directions so a lookup works from either side.
  for (const friendId of SEED_USER_IDS.slice(1, 6)) {
    friendships.push({ user_id: DEMO_ME_ID, friend_id: friendId })
    friendships.push({ user_id: friendId, friend_id: DEMO_ME_ID })
  }
  return friendships
}

function buildCrawls(base: number, active: Flyer[]): { crawls: Crawl[]; crawlStops: CrawlStop[] } {
  const crawls: Crawl[] = []
  const crawlStops: CrawlStop[] = []
  CRAWL_ROWS.forEach(([title, flyerIdxs], c) => {
    const id = seedId(KIND_CRAWL, c + 1)
    crawls.push({ id, title, created_by: SEED_USER_IDS[1 + c] })
    flyerIdxs.forEach((fi, position) => {
      const etaMin = CRAWL_FIRST_ETA_MIN + position * CRAWL_STEP_MIN
      crawlStops.push({
        crawl_id: id,
        flyer_id: active[fi].id,
        position,
        eta: new Date(base + etaMin * MIN).toISOString(),
      })
    })
  })
  return { crawls, crawlStops }
}

export function buildSeedData(now: Date): SeedData {
  const base = floorToQuarter(now)
  const active = buildActiveFlyers(base)
  const past = buildPastFlyers(now)
  const { crawls, crawlStops } = buildCrawls(base, active)
  return {
    users: buildUsers(),
    flyers: [...active, ...past],
    rsvps: buildRsvps(base, active, past),
    friendships: buildFriendships(),
    crawls,
    crawlStops,
  }
}
