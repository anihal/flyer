import type { BiltPartner } from '../lib/bilt.ts'
import { neighborhoodFor } from '../lib/rewards.ts'
import type { LngLat } from '../lib/geo.ts'

// Invented dining spots for the Night-Out Stitcher when Bilt Member MCP is disconnected.
// They are not Bilt partners, so they carry no URL and the UI labels them "Demo pairing".
const DEMO_PARTNERS: Readonly<Record<string, BiltPartner>> = {
  'Lower East Side': { name: 'Ludlow Lantern Bar', neighborhood: 'Lower East Side', offer: 'Demo: 2x points on drinks', url: '' },
  'East Village': { name: 'Tompkins Ember Kitchen', neighborhood: 'East Village', offer: 'Demo: 3x points before 8pm', url: '' },
  'West Village': { name: 'Morton Mill Wine Room', neighborhood: 'West Village', offer: 'Demo: 2x points on a first round', url: '' },
  SoHo: { name: 'Spring Kiln Café', neighborhood: 'SoHo', offer: 'Demo: 2x points on small plates', url: '' },
  Williamsburg: { name: 'Kent Tide Taproom', neighborhood: 'Williamsburg', offer: 'Demo: 3x points after 9pm', url: '' },
  Midtown: { name: 'Herald Brass Counter', neighborhood: 'Midtown', offer: 'Demo: 2x points on dinner', url: '' },
  Chelsea: { name: 'Highline Hearth Grill', neighborhood: 'Chelsea', offer: 'Demo: 2x points on dessert', url: '' },
  Flatiron: { name: 'Madison Brick Supper', neighborhood: 'Flatiron', offer: 'Demo: 3x points on a late bite', url: '' },
}
const FALLBACK: BiltPartner = { name: 'Corner Hours Diner', neighborhood: null, offer: 'Demo: 2x points tonight', url: '' }

export function demoPartnersFor(point: LngLat): BiltPartner[] {
  const area = neighborhoodFor(point)
  return [(area && DEMO_PARTNERS[area]) || FALLBACK]
}

export function isDemoPartner(partner: BiltPartner): boolean {
  return partner.url === ''
}
