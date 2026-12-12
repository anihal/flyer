import { useEffect, useRef, useState } from 'react'
import type { FocusEvent } from 'react'
import type { Flyer, User } from '../lib/types.ts'
import { formatWindow } from '../lib/time.ts'
import { Avatar } from './Avatar.tsx'

interface ProfileSheetProps {
  me: User
  streak: number
  nightsOut: number
  upcoming: Flyer[]
  onRename(name: string): Promise<void>
  onClose(): void
}

export function ProfileSheet({ me, streak, nightsOut, upcoming, onRename, onClose }: ProfileSheetProps) {
  // One clock read per open is enough for start-time labels.
  const [now] = useState(() => new Date())

  // A ref keeps the key listener bound once, even when the parent passes a new onClose each render.
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function onNameBlur(e: FocusEvent<HTMLInputElement>) {
    const input = e.currentTarget
    const name = input.value.trim()
    if (!name || name === me.name) {
      input.value = me.name
      return
    }
    try {
      await onRename(name)
    } catch (err) {
      console.error('Rename failed', err)
      input.value = me.name
    }
  }

  return (
    <section
      aria-label="Profile"
      className="fixed inset-x-0 bottom-0 z-20 max-h-[70vh] animate-[sheet-up_220ms_ease-out] overflow-y-auto rounded-t-2xl bg-paper px-4 pt-4 text-ink shadow-2xl"
      style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-ink/10 text-xl leading-none"
      >
        ×
      </button>

      <div className="flex items-center gap-3 pr-12">
        <Avatar user={me} size={48} />
        {/* Keyed by name, so an outside rename resets this uncontrolled input. */}
        <input
          key={me.name}
          defaultValue={me.name}
          aria-label="Display name"
          maxLength={40}
          onBlur={onNameBlur}
          className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-ink/20 bg-transparent px-3 font-display text-xl focus:border-ink focus:outline-none"
        />
      </div>

      <div className="mt-4 text-center">
        <p className="font-display text-7xl leading-none text-hot">{streak}</p>
        <p className="mt-1 font-hand text-lg">night streak</p>
        <p className="mt-2 text-sm text-ink/70">{nightsOut} nights out</p>
      </div>

      <h3 className="mt-5 font-display text-lg">Going</h3>
      {upcoming.length === 0 ? (
        <p className="mt-1 text-sm text-ink/70">Nothing planned yet</p>
      ) : (
        <ul className="mt-1 divide-y divide-ink/10">
          {upcoming.map((f) => (
            <li key={f.id} className="py-2">
              <p className="font-semibold">{f.title}</p>
              <p className="text-sm text-ink/70">{formatWindow(f, now)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
