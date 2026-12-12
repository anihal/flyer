import type { Config } from '@netlify/functions'
import { handleOsHook } from './lib/neighborhoodOs.ts'
import { adminRpc, userIdFromToken } from './lib/supabaseAdmin.ts'

export const config: Config = { path: '/api/neighborhood-os-hook' }

export default async (req: Request): Promise<Response> => {
  const rpc = adminRpc()
  if (!rpc) return Response.json({ error: 'Neighborhood OS demo is not configured' }, { status: 500 })
  return handleOsHook(req, {
    rpc,
    userIdFromToken,
    now: () => new Date(),
    secrets: { os: process.env.NEIGHBORHOOD_OS_SECRET, partner: process.env.PARTNER_CONSOLE_SECRET, venue: process.env.VENUE_CODE_SECRET },
  })
}
