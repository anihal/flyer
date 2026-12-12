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

// `inviteUrl` comes from inviteLinks.ts. Without it, Share sends the plain flyer link.
export async function shareFlyer(f: Flyer, inviteUrl?: string): Promise<'shared' | 'copied'> {
  const nav = (globalThis as { navigator?: ShareNav }).navigator
  const origin = (globalThis as { location?: { origin: string } }).location?.origin ?? ''
  const url = inviteUrl ?? flyerShareUrl(f.id, origin)

  if (nav?.share) {
    try {
      await nav.share({ title: f.title, text: f.title, url })
      return 'shared'
    } catch (err) {
      // AbortError means the user closed the share sheet: not a failure.
      if (isAbortError(err)) return 'shared'
      // Any other share error (e.g. NotAllowedError) falls through to the
      // clipboard, so the user can still get the link.
    }
  }

  if (!nav?.clipboard) {
    throw new Error('Sharing is not supported: no share or clipboard API')
  }
  await nav.clipboard.writeText(url)
  return 'copied'
}
