import { useEffect, useState } from 'react'

/** Datos de juego que acompañan a las capturas. */
export interface Extras {
  badges: number[]
  companion: string | null
  trainerName: string
  avatar: string
  message: string
}
/** En un cambio, `badges` son medallas a sumar; el resto reemplaza el valor. */
export type ExtrasChange = Partial<Extras>

export interface ExtrasStore {
  readExtras(): Extras
  saveExtras(change: ExtrasChange): void
  subscribe?(listener: () => void): () => void
}

const texts = ['trainerName', 'avatar', 'message'] as const
const localNames = {
  badges: 'badges', companion: 'companion', trainerName: 'trainer-name', avatar: 'trainer-avatar', message: 'message',
}

export function emptyExtras(): Extras {
  return { badges: [], companion: null, trainerName: '', avatar: '', message: '' }
}

export function parseChange(value: unknown): ExtrasChange {
  if (typeof value !== 'object' || value === null) return {}
  const record = value as Record<string, unknown>
  const change: ExtrasChange = {}
  if (Array.isArray(record.badges)) change.badges = record.badges.filter((id): id is number => typeof id === 'number')
  if (typeof record.companion === 'string' || record.companion === null) change.companion = record.companion
  for (const field of texts) {
    const text = record[field]
    if (typeof text === 'string') change[field] = text
  }
  return change
}

export function applyExtras(base: Extras, change: ExtrasChange): Extras {
  return { ...base, ...change, badges: [...new Set([...base.badges, ...change.badges ?? []])] }
}

export function parseExtras(value: unknown): Extras {
  return applyExtras(emptyExtras(), parseChange(value))
}

/** Reiniciar el progreso borra medallas y compañero; el carnet y el mensaje quedan. */
export function resetExtras(extras: Extras): Extras {
  return { ...extras, badges: [], companion: null }
}

const localKey = (field: keyof Extras, userId: string) => `pokelearn-${localNames[field]}:${userId}`

export function readLocalExtras(userId: string): Extras {
  const extras = emptyExtras()
  try {
    extras.companion = localStorage.getItem(localKey('companion', userId))
    for (const field of texts) extras[field] = localStorage.getItem(localKey(field, userId)) ?? ''
    const badges: unknown = JSON.parse(localStorage.getItem(localKey('badges', userId)) ?? '[]')
    extras.badges = parseChange({ badges }).badges ?? []
  } catch (error) {
    console.warn('No se pudieron leer los datos guardados:', error)
  }
  return extras
}

export function saveLocalExtras(userId: string, change: ExtrasChange) {
  const next = applyExtras(readLocalExtras(userId), change)
  for (const field of Object.keys(change) as (keyof Extras)[]) {
    const value = next[field]
    if (value === null) localStorage.removeItem(localKey(field, userId))
    else localStorage.setItem(localKey(field, userId), Array.isArray(value) ? JSON.stringify(value) : value)
  }
}

export function resetLocalExtras(userId: string) {
  localStorage.removeItem(localKey('badges', userId))
  localStorage.removeItem(localKey('companion', userId))
}

export function useExtras(store: ExtrasStore) {
  const [, setVersion] = useState(0)
  const refresh = () => setVersion((value) => value + 1)
  useEffect(() => store.subscribe?.(refresh), [store])

  let extras: Extras
  try {
    extras = store.readExtras()
  } catch (error) {
    console.warn('No se pudieron leer los datos guardados:', error)
    extras = emptyExtras()
  }

  function save(change: ExtrasChange) {
    try {
      store.saveExtras(change)
    } catch (error) {
      console.warn('No se pudo guardar:', error)
    }
    refresh()
  }

  return [extras, save] as const
}
