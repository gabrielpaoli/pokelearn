import { completedSpecies } from './adventure'
import type { CatalogPokemon } from './catalog'
import type { CompletedPokemon } from './progress'

const CAPTURES_PER_MEDAL = 10

/** Medallas ganadas con la última captura. */
export function newMedals(completed: CompletedPokemon[], region: { name: string; species: string[] }): string[] {
  const medals: string[] = []
  if (completed.length % CAPTURES_PER_MEDAL === 0) medals.push(`${completed.length} capturas`)
  if (region.species.every((species) => completedSpecies(species, completed))) medals.push(`Región ${region.name}`)
  return medals
}

function Medal({ icon, title, detail, earned }: { icon: string; title: string; detail: string; earned: boolean }) {
  return <li className={earned ? 'medal' : 'medal medal-locked'}>
    <span className="medal-icon" aria-hidden="true">{icon}</span>
    <strong>{title}</strong>
    <span>{detail}</span>
  </li>
}

export function Medals({ completed, catalog }: { completed: CompletedPokemon[]; catalog: CatalogPokemon[] | null }) {
  const earned = Math.floor(completed.length / CAPTURES_PER_MEDAL)
  const captured = new Set(completed.map((entry) => entry.identifier))
  const regions = new Map<string, { total: number; captured: number }>()
  for (const pokemon of [...catalog ?? []].sort((a, b) => a.generation - b.generation)) {
    const region = regions.get(pokemon.region) ?? { total: 0, captured: 0 }
    region.total++
    if (captured.has(pokemon.identifier)) region.captured++
    regions.set(pokemon.region, region)
  }

  return <ul className="medal-list">
    {Array.from({ length: earned + 1 }, (_, index) => {
      const goal = (index + 1) * CAPTURES_PER_MEDAL
      return <Medal key={goal} icon="🏅" title={`${goal} capturas`} earned={index < earned}
        detail={index < earned ? '¡Ganada!' : `Faltan ${goal - completed.length}`} />
    })}
    {Array.from(regions, ([name, region]) => <Medal key={name} icon="🏆" title={`Región ${name}`}
      earned={region.captured === region.total}
      detail={region.captured === region.total ? '¡Ganada!' : `${region.captured} de ${region.total}`} />)}
  </ul>
}
