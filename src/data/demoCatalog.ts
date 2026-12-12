// Fictional pop-ups at approximate street corners. Keep event numbers stable across rehearsals.
import type { Vibe } from '../lib/types.ts'
import { buildSeedData, SEED_USER_IDS, type SeedData } from './seed.ts'

type EventRow = [number, string, Vibe, number, number, string, number, number, string]

// ID, title, vibe, lat, lng, address, start and end minutes from the quarter hour, copy.
const events: EventRow[] = [
  // Lower East Side
  [34, 'Orchard Night Market · Scallion Pancakes', 'food', 40.7197, -73.9897, 'Orchard St & Delancey St', -50, 125, 'Watch the dough spiral into flaky layers at stall one.'],
  [35, 'Orchard Night Market · Pear Soda', 'drinks', 40.7197, -73.9897, 'Orchard St & Delancey St', -45, 140, 'Pick ginger or black pepper for your sparkling pear juice at stall two.'],
  [36, 'Orchard Night Market · Pocket Prints', 'art', 40.7197, -73.9897, 'Orchard St & Delancey St', -30, 150, 'Ink a tiny skyline on a hand press at stall three.'],
  [37, 'Copperstoop Rent Day Supper', 'food', 40.718, -73.9893, 'Broome St & Ludlow St', 25, 145, 'Sponsored by Copperstoop. Join a long table for new neighbors. Bring a story about your first apartment.'],
  [38, 'Fire Escapes on Film', 'outdoors', 40.7173, -73.9914, 'Grand St & Orchard St', 60, 125, 'A slow photo walk looking for ironwork and shadows. Phone cameras welcome.'],
  [39, 'Jacket Clinic Pop-Up', 'popup', 40.7192, -73.9867, 'Essex St & Delancey St', -60, 100, 'Bring torn denim and leave with a visible patch stitched by hand.'],
  [40, 'The Pickle Brine Brass Band', 'music', 40.7158, -73.9896, 'Canal St & Essex St', 45, 165, 'A five-piece horn section plays dance tunes from a loading dock.'],
  [41, 'Roommates Tell All', 'comedy', 40.7214, -73.9852, 'Norfolk St & Rivington St', 100, 210, 'Pairs of comics tell both sides of the same kitchen disaster.'],

  // East Village
  [42, 'Steam Basket Stall', 'food', 40.7267, -73.9837, 'E 7th St & 1st Ave', -35, 110, 'Start with a soft bun stuffed with black mushrooms and chives.'],
  [43, 'Broth Alley Noodle Pop-Up', 'food', 40.728, -73.9827, 'E 9th St & 1st Ave', 15, 165, 'Pull your own ribbon noodles and choose a chili oil.'],
  [44, 'Black Sesame Sundae Cart', 'food', 40.7293, -73.9817, 'E 11th St & 1st Ave', 50, 205, 'Finish with sesame soft serve under a sheet of caramel glass.'],
  [45, 'Softstep Social Stretch', 'outdoors', 40.726, -73.9813, 'E 7th St & Ave A', 20, 95, 'Sponsored by Softstep. Join a winter warm-up walk with gentle standing stretches.'],
  [46, 'Ten-Minute Portrait Booth', 'art', 40.7271, -73.9846, 'St Marks Pl & 1st Ave', -20, 170, 'Sit for a charcoal sketch while a poet writes your caption.'],
  [47, 'Synth Repair Café', 'popup', 40.7315, -73.9843, 'E 12th St & 2nd Ave', 75, 220, 'Bring a noisy keyboard to the workbench and try the demo rack.'],
  [48, 'The Corner Chorus', 'music', 40.7248, -73.9852, 'E 4th St & 1st Ave', -15, 90, 'Learn a harmony by ear and join the last song.'],
  [49, 'Velvet Basement Dance Swap', 'party', 40.7286, -73.9795, 'E 11th St & Ave A', 110, 280, 'Two dancers trade the floor every eight bars. Beginners get the first round.'],
  [50, 'Tiny Museum of Lost Keys', 'art', 40.725, -73.9888, 'E 3rd St & 2nd Ave', -60, 130, 'Read imagined histories of keys found on city sidewalks.'],

  // West Village
  [51, 'Brownstone Architecture Tour', 'outdoors', 40.7332, -74.0027, 'Christopher St & 7th Ave S', 15, 95, 'Learn to spot a raised basement and trace the changing shape of the stoop.'],
  [52, 'Window Box Gallery Opening', 'art', 40.7341, -74.0043, 'Grove St & Bleecker St', -15, 155, 'Meet the sculptor building entire city blocks inside flower boxes.'],
  [53, 'Lantern Yard Folk Set', 'music', 40.7358, -74.0051, 'Perry St & Bleecker St', 85, 210, 'Three voices and a borrowed banjo fill a lantern-lit courtyard.'],
  [54, 'Cornerkin Neighborhood Table', 'food', 40.732, -74.0061, 'Morton St & Hudson St', -45, 145, 'Sponsored by Cornerkin. Join a neighborhood dining swap. Taste two winter soups and take home the recipes.'],
  [55, 'Village Chess Clock Social', 'popup', 40.734, -74.0006, 'W 10th St & Greenwich Ave', 40, 170, 'Five-minute games with a fresh opponent at every bell.'],
  [56, 'The Unreliable Tour Guide', 'comedy', 40.7301, -74.0033, 'Bedford St & Downing St', 95, 185, 'Guess which tales about the block a comic invented on the spot.'],
  [57, 'River Light Photo Walk', 'outdoors', 40.7351, -74.0098, 'Charles St & West St', 30, 120, 'Follow reflections along the waterfront and trade your best shot at the end.'],
  [58, 'Cider and Cloves', 'drinks', 40.7366, -74.0038, 'W 11th St & Bleecker St', -70, 135, 'Compare three warm ciders with different spice blends.'],
  [59, 'Little Loom Maker Market', 'shopping', 40.7368, -74.0062, 'Bank St & Hudson St', -15, 170, 'Shop handwoven scarves and see a tiny tapestry come together.'],

  // SoHo
  [60, 'Cast Iron Photo Walk', 'outdoors', 40.7216, -74.0003, 'Broome St & Greene St', 20, 90, 'Frame the same cast iron columns in wide angle and close-up.'],
  [61, 'Cut Paper Gallery Opening', 'art', 40.7233, -73.9994, 'Spring St & Greene St', -35, 150, 'Walk through a hanging forest cut from old sewing patterns.'],
  [62, 'Second Seam Fashion Pop-Up', 'shopping', 40.725, -73.9983, 'Prince St & Greene St', 60, 235, 'Try reversible coats pieced together from tailoring scraps.'],
  [63, 'Pocketfold Design Lab', 'popup', 40.7229, -74.0028, 'Broome St & West Broadway', -10, 165, 'Sponsored by Pocketfold. Join a wallet-making workshop with surplus sailcloth.'],
  [64, 'Museum Evening · Type in Motion', 'art', 40.7245, -74.0021, 'Spring St & West Broadway', 35, 185, 'Turn hand-painted shop signs into short animations at a pop-up design museum.'],
  [65, 'Espresso Tonic Window', 'drinks', 40.724, -74.0007, 'Spring St & Wooster St', -90, 75, 'Order a citrus peel twist with a double shot over tonic.'],
  [66, 'Runway Sound Check', 'music', 40.7224, -73.9981, 'Spring St & Mercer St', 125, 245, 'A percussion duo samples sewing machines for a live runway score.'],
  [67, 'Chain Stitch Monograms', 'popup', 40.7263, -73.9998, 'Prince St & West Broadway', -25, 100, 'Bring a cap for a custom initial in bright thread.'],
  [68, 'After the Fitting', 'party', 40.7272, -74.0018, 'Prince St & Thompson St', 140, 300, 'Wear your loudest print to a disco in a converted fitting room.'],

  // Williamsburg
  [69, 'Dockside Maker Market', 'shopping', 40.7187, -73.9627, 'N 4th St & Kent Ave', -65, 130, 'Browse driftwood frames and small-batch ceramic cups on the river side of the block.'],
  [70, 'Warehouse Listening Room', 'music', 40.7205, -73.9615, 'N 6th St & Kent Ave', 35, 165, 'Settle into a floor cushion for a tape loop performance.'],
  [71, 'Bridge Lights Dance Hall', 'party', 40.7219, -73.9592, 'N 8th St & Wythe Ave', 90, 270, 'Follow a short swing lesson with a full band on the dance floor.'],
  [72, 'Tidepocket Wellness Walk', 'outdoors', 40.7228, -73.9603, 'N 9th St & Kent Ave', 25, 100, 'Sponsored by Tidepocket. Join a quiet waterfront loop with a tea break.'],
  [73, 'Market Shed · Arepas', 'food', 40.715, -73.9602, 'Bedford Ave & Grand St', -20, 160, 'Choose black beans or roast squash in a griddled corn pocket.'],
  [74, 'Market Shed · Cocoa Bar', 'drinks', 40.715, -73.9602, 'Bedford Ave & Grand St', -5, 155, 'Whisk a cup of dark cocoa and add toasted marshmallow.'],
  [75, 'Market Shed · Enamel Pins', 'shopping', 40.715, -73.9602, 'Bedford Ave & Grand St', 15, 175, 'Collect tiny versions of neighborhood corner stores.'],
  [76, 'Paper Moon Puppet Show', 'art', 40.713, -73.9641, 'S 2nd St & Berry St', 70, 150, 'Shadow puppets act out a midnight ferry crossing.'],
  [77, 'The Group Chat Live', 'comedy', 40.7193, -73.9552, 'N 8th St & Driggs Ave', 105, 210, 'An improv team stages a fictional group chat planning a birthday party.'],

  // Midtown
  [78, 'Pocket Museum of Commuting', 'art', 40.7509, -73.9892, 'W 34th St & Broadway', -45, 120, 'Handle replicas of old transit tokens and stamp a souvenir transfer.'],
  [79, 'Garment District Sketch Walk', 'outdoors', 40.7521, -73.9883, 'W 36th St & Broadway', 60, 145, 'Borrow a pencil to sketch the folds of fabric in shop windows.'],
  [80, 'Button Box Bazaar', 'shopping', 40.7534, -73.9874, 'W 38th St & Broadway', -25, 210, 'Find the missing button for your favorite coat among hundreds of glass jars.'],
  [81, 'Ledgerkite Rent Day Arcade', 'popup', 40.7489, -73.988, 'W 32nd St & 6th Ave', -35, 155, 'Sponsored by Ledgerkite. Join a rent day game night. Fit miniature furniture into tricky apartment layouts.'],
  [82, 'Curry Puff Cart', 'food', 40.7525, -73.9917, 'W 35th St & 7th Ave', -15, 140, 'Try a flaky pastry filled with curried potato and peas.'],
  [83, 'Lunch Break Big Band', 'music', 40.754, -73.9842, 'W 40th St & 6th Ave', 40, 160, 'Office musicians bring their lunchtime rehearsals to a lobby stage.'],
  [84, 'One Floor Up', 'comedy', 40.7553, -73.987, 'W 41st St & Broadway', 90, 185, 'Comics turn awkward elevator rides into two-minute scenes.'],
  [85, 'Winter Citrus Flight', 'drinks', 40.7522, -73.9794, 'E 42nd St & Madison Ave', -60, 105, 'Compare blood orange, yuzu and pomelo in three little glasses.'],
  [86, 'Lobby Ballroom', 'party', 40.7563, -73.9803, 'W 46th St & 5th Ave', 130, 275, 'Learn a box step under the lobby clock before the waltz begins.'],

  // Chelsea
  [87, 'West 23rd Poster Gallery', 'art', 40.744, -73.998, 'W 23rd St & 8th Ave', -25, 125, 'See gig posters from imaginary bands and vote for the best lineup.'],
  [88, 'Corner Flatbread Oven', 'food', 40.7428, -73.9955, 'W 23rd St & 7th Ave', 10, 155, 'Catch a flatbread straight from the oven with thyme and lemon.'],
  [89, 'Hearthloop Dining Club', 'food', 40.7451, -74.0008, 'W 23rd St & 9th Ave', 45, 200, 'Sponsored by Hearthloop. Join a neighborhood dinner built around a single winter vegetable.'],
  [90, 'Museum Evening · Neon Letters', 'art', 40.7464, -74.0036, 'W 23rd St & 10th Ave', 30, 190, 'Trace the history of a sign from pencil sketch to glowing storefront.'],
  [91, 'Bike Bell Orchestra', 'music', 40.7439, -74.0054, 'W 19th St & 10th Ave', -10, 90, 'Ring along with a conductor on a cargo bike. Spare bells provided.'],
  [92, 'Cobalt Glass Maker Market', 'shopping', 40.742, -74.0015, 'W 19th St & 9th Ave', -40, 165, 'Find blue glass pendants and watch an artist assemble a mosaic.'],
  [93, 'Portraits After Rain', 'art', 40.7442, -74.0049, 'W 20th St & 10th Ave', 85, 220, 'A gallery opening for portraits made entirely in puddle reflections.'],
  [94, 'Warehouse Architecture Walk', 'outdoors', 40.745, -74.0044, 'W 21st St & 10th Ave', 20, 115, 'Follow old freight entrances to see how warehouses became studios.'],
  [95, 'Patchwork Dance Party', 'party', 40.7413, -73.9999, 'W 19th St & 8th Ave', 115, 260, 'A rotating cast of selectors builds a set one record at a time.'],

  // Flatiron
  [96, 'Broadway Book Arts Fair', 'popup', 40.7411, -73.9898, 'W 23rd St & Broadway', 45, 180, 'Fold a tiny accordion book at the printmakers’ table.'],
  [97, 'Maple Custard Window', 'food', 40.7418, -73.9888, 'W 24th St & 5th Ave', 100, 240, 'End the walk with a warm custard tart and a pinch of sea salt.'],
  [98, 'Pacepetal Wellness Club', 'outdoors', 40.743, -73.9878, 'W 26th St & 5th Ave', -10, 110, 'Sponsored by Pacepetal. Join a social walking loop with a choice of two paces.'],
  [99, 'Clock Face Architecture Tour', 'outdoors', 40.7413, -73.9868, 'E 24th St & Madison Ave', 40, 135, 'Look up for stone numerals, gilded hands and hidden bells.'],
  [100, 'Pocket Square Pop-Up', 'shopping', 40.7394, -73.9909, 'W 21st St & 5th Ave', -45, 145, 'Stamp a cotton square with a hand-carved geometric pattern.'],
  [101, 'Snow Globe Museum Evening', 'art', 40.7401, -73.9875, 'E 22nd St & Madison Ave', 30, 170, 'Inspect tiny city scenes through magnifying lenses at a traveling museum.'],
  [102, 'Hot Honey Corn Stall', 'food', 40.7425, -73.9849, 'E 26th St & Park Ave S', -30, 125, 'Brush roasted corn with pepper honey and a squeeze of lime.'],
  [103, 'The Last Slide', 'comedy', 40.7444, -73.9869, 'W 28th St & 5th Ave', 120, 230, 'Comics pitch impossible inventions using slides they have never seen.'],
]

const routes: [string, number[]][] = [
  ['East Village Food Crawl', [42, 43, 44]],
  ['West Village Stoop to Stage', [51, 52, 53]],
  ['SoHo in Three Textures', [60, 61, 62]],
  ['Williamsburg Waterfront Grooves', [69, 70, 71]],
  ['Midtown by Hand', [78, 79, 80]],
  ['Chelsea to Flatiron on 23rd', [87, 88, 96, 97]],
]

function demoId(kind: '02' | '03', n: number): string {
  return `00000000-0000-4000-8000-${kind}${String(n).padStart(10, '0')}`
}

export function buildDemoData(now: Date): SeedData {
  const data = buildSeedData(now)
  const minute = 60_000
  const base = Math.floor(now.getTime() / (15 * minute)) * 15 * minute
  const at = (minutes: number) => new Date(base + minutes * minute).toISOString()

  for (const [n, title, vibe, lat, lng, address, start, end, copy] of events) {
    data.flyers.push({
      id: demoId('02', n), title, vibe, lat, lng, address,
      description: `Fictional demo · ${copy}`,
      starts_at: at(start), ends_at: at(end), boosted: false,
      source: 'user', source_url: null, image_url: null,
      created_by: SEED_USER_IDS[1 + n % (SEED_USER_IDS.length - 1)],
    })
  }

  routes.forEach(([title, stops], i) => {
    const id = demoId('03', i + 3)
    const friend = SEED_USER_IDS[1 + i % 5]
    data.crawls.push({ id, title, created_by: friend })
    stops.forEach((n, position) => {
      const flyer_id = demoId('02', n)
      data.crawlStops.push({ crawl_id: id, flyer_id, position, eta: at(30 + 45 * position) })
      data.rsvps.push({ user_id: friend, flyer_id, status: 'going', created_at: at(-20 - i * 5) })
    })
  })
  return data
}
