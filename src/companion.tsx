import { useState } from 'react'
import { PokemonImage } from './pokemon-image'
import type { CompletedPokemon } from './progress'

// La elección se guarda por cuenta, solo en este dispositivo.
export function useCompanion(userId = 'local') {
  const key = `pokelearn-companion:${userId}`
  const [identifier, setIdentifier] = useState(() => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  })

  function choose(next: string | null) {
    setIdentifier(next)
    try {
      if (next === null) localStorage.removeItem(key)
      else localStorage.setItem(key, next)
    } catch (error) {
      console.warn('No se pudo recordar el compañero:', error)
    }
  }

  return [identifier, choose] as const
}

export function Companion({ entry, message }: { entry: CompletedPokemon; message: string }) {
  return <div className="companion">
    <PokemonImage src={entry.pokemon.image} className="companion-image" alt={`Tu compañero ${entry.pokemon.name}`}
      fallbackText="★" fallbackClassName="companion-image" />
    <p><strong>{entry.pokemon.name}</strong>{message}</p>
  </div>
}
