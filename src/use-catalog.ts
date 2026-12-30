import { useEffect, useState } from 'react'
import { loadCatalog } from './catalog'
import type { CatalogPokemon } from './catalog'

export type CatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; pokemon: CatalogPokemon[] }

export function useCatalog() {
  const [catalog, setCatalog] = useState<CatalogState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    let active = true
    setCatalog({ status: 'loading' })
    loadCatalog(controller.signal).then((pokemon) => {
      if (active) setCatalog({ status: 'ready', pokemon })
    }).catch((error: unknown) => {
      if (!active) return
      console.error('No se pudo cargar el catálogo:', error)
      setCatalog({ status: 'error' })
    }).finally(() => clearTimeout(timeout))
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt])

  return { catalog, retry: () => setAttempt((value) => value + 1) }
}
