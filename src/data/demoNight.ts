// Fictional local rehearsal only. Keep these profiles separate from the regular demo accounts.
import { nightKey, nyDateParts } from '../lib/time.ts'
import type { Flyer } from '../lib/types.ts'
import { buildDemoData } from './demoCatalog.ts'
import { DEMO_ME_ID, type SeedData } from './seed.ts'

function id(n: number): string {
  return `00000000-0000-4000-8000-0800000000${n}`
}

export const TONY_ID = id(10)
export const DJ_ID = id(11)
export const ALEX_ID = id(12)
export const PAULIE_ID = id(13)
export const SET_ID = id(20)
export const BAR_ID = id(21)

const setGuests = [
  [ALEX_ID, 'Alex Mahaffey'], [PAULIE_ID, 'Paulie Gualtieri'], [id(14), 'Silvio Dante'],
] as const
const barGuests = [
  [id(15), 'Christopher Moltisanti'], [id(16), 'Adriana La Cerva'],
  [id(17), 'Carmela Soprano'], [id(18), 'Janice Soprano'], [id(19), 'Artie Bucco'],
] as const

function connect(data: SeedData, a: string, b: string) {
  data.friendships.push({ user_id: a, friend_id: b }, { user_id: b, friend_id: a })
}

// Resolve each wall time independently because the UTC offset can change during the bar event.
function nightClock(now: Date) {
  const [year, month, day] = nightKey(now).split('-').map(Number)
  return (hour: number, minute = 0, weeks = 0) => {
    const wall = Date.UTC(year, month - 1, day + 7 * weeks, hour, minute)
    for (const offset of [4, 5]) {
      const date = new Date(wall + offset * 3_600_000)
      if (nyDateParts(date).hour === hour % 24) return date.toISOString()
    }
    throw new Error('Could not resolve New York demo time')
  }
}

function events(now: Date): Flyer[] {
  const at = nightClock(now)
  const base = { source: 'user', source_url: null, image_url: null, boosted: false } as const
  const set: Flyer = {
    ...base, id: SET_ID, title: 'Afterglow', vibe: 'music', created_by: DJ_ID, boosted: true,
    description: 'Fictional demo · DJ D-Sol (David Solomon) spins house and disco until midnight.',
    address: 'The Copper Room · Berry St & N 6th St', lat: 40.7184, lng: -73.9591,
    starts_at: at(21), ends_at: at(24),
  }
  const dinner = { ...base, vibe: 'food', starts_at: at(19, 30), ends_at: at(20, 45) } as const
  const flyers: Flyer[] = [
    set,
    {
      ...base, id: BAR_ID, title: 'Back to the ’80s', vibe: 'drinks', created_by: DEMO_ME_ID,
      description: 'Fictional demo · Free dive bar dance night. Bring your favorite cassette.',
      address: 'The Rusty Cassette · Bedford Ave & N 5th St', lat: 40.7169, lng: -73.9585,
      starts_at: at(24, 15), ends_at: at(27),
    },
    {
      ...dinner, id: id(22), title: 'Juniper Table', created_by: ALEX_ID,
      description: 'Fictional demo · Dinner with handmade pasta and brown butter sage.',
      address: 'Wythe Ave & N 5th St', lat: 40.7187, lng: -73.9611,
    },
    {
      ...dinner, id: id(23), title: 'Northside Supper', created_by: PAULIE_ID,
      description: 'Fictional demo · Share wood-fired pies and a winter salad.',
      address: 'Berry St & N 9th St', lat: 40.7204, lng: -73.9575,
    },
    {
      ...base, id: id(24), title: 'Blue Ink Studio', vibe: 'art', created_by: id(14),
      description: 'Fictional demo · Pull a two-color screen print of the East River skyline.',
      address: 'Kent Ave & Metropolitan Ave', lat: 40.7173, lng: -73.9641,
      starts_at: at(18, 30), ends_at: at(20),
    },
    {
      ...base, id: id(25), title: 'Needle Drop Market', vibe: 'shopping', created_by: id(15),
      description: 'Fictional demo · Dig through crates of disco singles and try them on headphones.',
      address: 'Bedford Ave & N 12th St', lat: 40.7219, lng: -73.9538,
      starts_at: at(19), ends_at: at(20, 30),
    },
    {
      ...base, id: id(26), title: 'The Five Minute Club', vibe: 'comedy', created_by: id(16),
      description: 'Fictional demo · Six comics try five minutes of new material each.',
      address: 'Driggs Ave & Grand St', lat: 40.7134, lng: -73.958,
      starts_at: at(19, 45), ends_at: at(20, 40),
    },
    {
      ...base, id: id(27), title: 'Velvet Keys', vibe: 'music', created_by: id(17),
      description: 'Fictional demo · A piano trio takes requests from the room.',
      address: 'Wythe Ave & N 12th St', lat: 40.7235, lng: -73.9573,
      starts_at: at(24, 30), ends_at: at(27),
    },
    {
      ...base, id: id(28), title: 'Quarter Play', vibe: 'popup', created_by: id(18),
      description: 'Fictional demo · Pair up for a pinball tournament on vintage machines.',
      address: 'Union Ave & Metropolitan Ave', lat: 40.7145, lng: -73.9517,
      starts_at: at(24, 45), ends_at: at(25, 45),
    },
    {
      ...base, id: id(29), title: 'Night Shift Noodles', vibe: 'food', created_by: id(19),
      description: 'Fictional demo · Grab a counter seat for hand-pulled noodles in chili oil.',
      address: 'Wythe Ave & Grand St', lat: 40.7162, lng: -73.9636,
      starts_at: at(24, 25), ends_at: at(27, 30),
    },
    {
      ...base, id: id(30), title: 'Prism Dance Floor', vibe: 'party', created_by: ALEX_ID,
      description: 'Fictional demo · Dance to garage and UK funky under spinning mirror balls.',
      address: 'Roebling St & N 9th St', lat: 40.7187, lng: -73.9531,
      starts_at: at(25), ends_at: at(28),
    },
  ]
  const shows = [
    [-3, 'Side A'], [-2, 'Deep Cuts'], [-1, 'Neon Current'],
    [1, 'Blue Hour'], [2, 'Mirrorball'], [3, 'Analog Love'],
    [4, 'Night Ferry'], [5, 'Disco Circuit'], [6, 'Velvet Radio'],
  ] as const
  for (const [week, title] of shows) {
    flyers.push({
      ...set, id: id(40 + week), title, boosted: false,
      starts_at: at(21, 0, week), ends_at: at(24, 0, week),
    })
  }
  return flyers
}

export function buildDemoNight(now: Date): SeedData {
  const data = buildDemoData(now)
  for (const user of data.users) {
    if (user.id === DEMO_ME_ID) user.name = 'Casey Park'
    else if (!data.friendships.some(link => link.user_id === user.id)) connect(data, DEMO_ME_ID, user.id)
  }
  data.users.push(
    { id: TONY_ID, name: 'Tony Soprano', avatar_url: null },
    { id: DJ_ID, name: 'DJ D-Sol (demo)', avatar_url: null },
  )
  data.flyers.push(...events(now))
  connect(data, TONY_ID, DEMO_ME_ID)
  connect(data, TONY_ID, DJ_ID)
  for (const user_id of [TONY_ID, DJ_ID]) {
    data.rsvps.push({ user_id, flyer_id: data.flyers[0].id, status: 'interested', created_at: now.toISOString() })
  }
  for (const [flyer_id, guests] of [[SET_ID, setGuests], [BAR_ID, barGuests]] as const) {
    for (const [user_id, name] of guests) {
      data.users.push({ id: user_id, name, avatar_url: null })
      connect(data, TONY_ID, user_id)
      data.rsvps.push({ user_id, flyer_id, status: 'going', created_at: now.toISOString() })
    }
  }
  return data
}
