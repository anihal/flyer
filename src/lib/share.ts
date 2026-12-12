import { inviteUrl } from './inviteLinks.ts'
import type { Flyer } from './types.ts'

// Node's Navigator type has no `share`, so describe only what we use.
interface ShareNav {
  share?: (data: { title: string; text: string; url: string }) => Promise<void>
  clipboard?: { writeText: (text: string) => Promise<void> }
}

export function flyerShareUrl(id: string, origin: string): string {
  return `${origin}/?flyer=${encodeURIComponent(id)}`
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

function shareOrigin() {
  return (globalThis as { location?: { origin: string } }).location?.origin ?? ''
}

function shareNav() {
  return (globalThis as { navigator?: ShareNav }).navigator
}

async function copyUrl(url: string) {
  const clipboard = shareNav()?.clipboard
  if (!clipboard) throw new Error('Copying is not supported on this device')
  await clipboard.writeText(url)
}

async function shareUrl(f: Flyer, url: string): Promise<'shared' | 'copied' | 'cancelled'> {
  const nav = shareNav()
  if (nav?.share) {
    try {
      await nav.share({ title: f.title, text: f.title, url })
      return 'shared'
    } catch (err) {
      if (isAbortError(err)) return 'cancelled'
      // Other failures fall through to the clipboard.
    }
  }
  await copyUrl(url)
  return 'copied'
}

export async function shareFlyer(f: Flyer, explicitInviteUrl?: string): Promise<'shared' | 'copied'> {
  const origin = shareOrigin()
  if (explicitInviteUrl !== undefined) {
    const url = new URL(explicitInviteUrl)
    const q = url.searchParams
    if (url.origin !== origin || url.pathname !== '/' || url.hash || url.username || url.password ||
      q.size !== 2 || q.get('flyer') !== f.id || !q.get('invite')) throw new Error('Invalid invitation')
  }
  const result = await shareUrl(f, explicitInviteUrl ?? flyerShareUrl(f.id, origin))
  // Regular Share treats closing the sheet as a silent completion.
  return result === 'cancelled' ? 'shared' : result
}

export async function shareInvite(f: Flyer, code: string) {
  return shareUrl(f, inviteUrl(f.id, code, shareOrigin()))
}

export async function copyInvite(f: Flyer, code: string): Promise<void> {
  await copyUrl(inviteUrl(f.id, code, shareOrigin()))
}
