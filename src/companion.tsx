import { PokemonImage } from './pokemon-image'
import type { CompletedPokemon } from './progress'

export function Companion({ entry, message }: { entry: CompletedPokemon; message: string }) {
  return <div className="companion">
    <PokemonImage src={entry.pokemon.image} className="companion-image" alt={`Tu compañero ${entry.pokemon.name}`}
      fallbackText="★" fallbackClassName="companion-image" />
    <p><strong>{entry.pokemon.name}</strong>{message}</p>
  </div>
}
