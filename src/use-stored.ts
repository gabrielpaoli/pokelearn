import { useState } from 'react'

/** Texto guardado por cuenta, solo en este dispositivo. */
export function useStored(name: string, userId = 'local') {
  const key = `pokelearn-${name}:${userId}`
  const [value, setValue] = useState(() => {
    try {
      return localStorage.getItem(key) ?? ''
    } catch {
      return ''
    }
  })

  function save(next: string) {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch (error) {
      console.warn('No se pudo guardar:', error)
    }
  }

  return [value, save] as const
}
