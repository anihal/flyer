import type { Config } from '@netlify/functions'
import { getAdminClient } from './lib/supabaseAdmin.ts'
import { handleWhopWebhook } from './lib/whopWebhook.ts'

export const config: Config = { path: '/api/whop-webhook' }

export default async (req: Request): Promise<Response> =>
  handleWhopWebhook(req, process.env.WHOP_WEBHOOK_SECRET, getAdminClient)
