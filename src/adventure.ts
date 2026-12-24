import { randomPokemon } from './pokemon'
import type { CompletedPokemon } from './progress'

interface Resource {
  name: string
  url: string
}

export interface Region {
  name: string
  species: string[]
}

export interface Selection {
  region: Region
  species: string
  identifier: string
  varieties: string[]
}

const regionNames: Record<string, string> = {
  kanto: 'Kanto', johto: 'Johto', hoenn: 'Hoenn', sinnoh: 'Sinnoh',
  unova: 'Teselia', kalos: 'Kalos', alola: 'Alola', galar: 'Galar', paldea: 'Paldea',
}

export function regionName(name: string): string {
  return regionNames[name] ?? name.charAt(0).toUpperCase() + name.slice(1)
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`PokéAPI respondió con el código ${response.status}.`)
  return response.json()
}

export function completedSpecies(species: string, completed: CompletedPokemon[]): boolean {
  const entries = completed.filter((entry) => entry.species === species)
  const latest = entries.at(-1)
  if (!latest) return false
  const finished = new Set(entries.map((entry) => entry.identifier))
  return latest.varieties.every((identifier) => finished.has(identifier))
}

export function createAdventureLoader() {
  let generations: Resource[] | null = null
  const regions = new Map<string, Region>()

  return async function findNext(completed: CompletedPokemon[], signal: AbortSignal): Promise<Selection | null> {
    if (!generations) {
      let url: string | null = 'https://pokeapi.co/api/v2/generation?limit=100'
      const all: Resource[] = []
      while (url) {
        const page: { next: string | null; results: Resource[] } = await getJson(url, signal)
        all.push(...page.results)
        url = page.next
      }
      if (!all.length) throw new Error('No hay regiones disponibles.')
      all.sort((a, b) => Number(a.url.match(/\/(\d+)\/?$/)?.[1]) - Number(b.url.match(/\/(\d+)\/?$/)?.[1]))
      generations = all
    }

    const finished = new Set(completed.map((entry) => entry.identifier))
    for (const generation of generations) {
      let region = regions.get(generation.name)
      if (!region) {
        const data = await getJson<{ main_region: Resource; pokemon_species: Resource[] }>(generation.url, signal)
        if (!data.main_region || !data.pokemon_species.length) throw new Error('La región está incompleta.')
        const name = data.main_region.name
        region = {
          name: regionName(name),
          species: data.pokemon_species.map((entry) => entry.name),
        }
        regions.set(generation.name, region)
      }

      const candidates = region.species.filter((species) => !completedSpecies(species, completed))
      while (candidates.length) {
        const species = randomPokemon(candidates)
        candidates.splice(candidates.indexOf(species), 1)
        const data = await getJson<{ varieties: { pokemon: Resource }[] }>(
          `https://pokeapi.co/api/v2/pokemon-species/${encodeURIComponent(species)}`, signal,
        )
        const varieties = data.varieties.map((entry) => entry.pokemon.name)
        if (!varieties.length) throw new Error(`No hay formas disponibles para ${species}.`)
        const remaining = varieties.filter((identifier) => !finished.has(identifier))
        if (remaining.length) return { region, species, identifier: randomPokemon(remaining), varieties }
      }
    }
    return null
  }
}
