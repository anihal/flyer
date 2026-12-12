import type { Config } from '@netlify/functions'
import { handleBiltWebhook } from './lib/biltWebhook.ts'
import { adminRpc } from './lib/supabaseAdmin.ts'

export const config: Config = { path: '/api/bilt-webhook' }

export default async (req: Request): Promise<Response> => {
  const rpc = adminRpc()
  if (!rpc) return Response.json({ error: 'Webhook not configured' }, { status: 500 })
  return handleBiltWebhook(req, { rpc, secret: process.env.BILT_WEBHOOK_SECRET, now: () => new Date() })
}
