import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getAdminClient } from './supabaseAdmin.ts'

test('throws naming the missing var', () => {
  const originalEnv = process.env
  try {
    process.env = { SUPABASE_SERVICE_ROLE_KEY: 'test-key' }
    assert.throws(() => getAdminClient(), /SUPABASE_URL/)

    process.env = { SUPABASE_URL: 'https://flyer.test' }
    assert.throws(() => getAdminClient(), /SUPABASE_SERVICE_ROLE_KEY/)
  } finally {
    process.env = originalEnv
  }
})
