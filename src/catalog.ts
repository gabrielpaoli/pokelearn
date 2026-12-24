import { regionName } from './adventure'

export interface CatalogPokemon {
  identifier: string
  region: string
  generation: number
  id: number
  name: string
  formName: string | null
  image: string | null
}

interface CatalogResponse {
  data?: {
    pokemon: {
      id: number
      name: string
      is_default: boolean
      pokemonspecy: {
        id: number
        name: string
        generation: { id: number; region: { name: string } }
        pokemonspeciesnames: { name: string }[]
      }
      pokemonsprites: { artwork: string | null; home: string | null; front: string | null }[]
      pokemonforms: { form_name: string; pokemonformnames: { name: string }[] }[]
    }[]
  }
  errors?: { message: string }[]
}

const query = `{
  pokemon(order_by: {id: asc}) {
    id name is_default
    pokemonspecy {
      id name generation { id region { name } }
      pokemonspeciesnames(where: {language_id: {_eq: 7}}) { name }
    }
    pokemonsprites {
      artwork: sprites(path: "$.other.official-artwork.front_default")
      home: sprites(path: "$.other.home.front_default")
      front: sprites(path: "$.front_default")
    }
    pokemonforms { form_name pokemonformnames(where: {language_id: {_eq: 7}}) { name } }
  }
}`

export async function loadCatalog(signal: AbortSignal): Promise<CatalogPokemon[]> {
  const response = await fetch('https://graphql.pokeapi.co/v1beta2', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
    signal,
  })
  if (!response.ok) throw new Error(`PokéAPI respondió con el código ${response.status}.`)
  const result: CatalogResponse = await response.json()
  if (result.errors?.length) throw new Error(result.errors.map((error) => error.message).join(', '))
  if (!Array.isArray(result.data?.pokemon) || !result.data.pokemon.length) {
    throw new Error('El catálogo de PokéAPI está vacío o incompleto.')
  }
  const identifiers = new Set<string>()
  return result.data.pokemon.map((entry) => {
    const species = entry.pokemonspecy
    if (!entry.name || identifiers.has(entry.name) || !species?.id ||
        !species.generation?.id || !species.generation.region?.name ||
        !Array.isArray(species.pokemonspeciesnames) || !Array.isArray(entry.pokemonsprites) ||
        !Array.isArray(entry.pokemonforms)) {
      throw new Error('El catálogo de PokéAPI está incompleto.')
    }
    identifiers.add(entry.name)
    const form = entry.pokemonforms[0]
    const sprites = entry.pokemonsprites[0]
    return {
      identifier: entry.name,
      region: regionName(species.generation.region.name),
      generation: species.generation.id,
      id: species.id,
      name: species.pokemonspeciesnames[0]?.name ?? species.name,
      formName: entry.is_default ? null : form?.pokemonformnames[0]?.name
        ?? (form?.form_name ? `Forma ${form.form_name.replace(/-/g, ' ')}` : `Forma ${entry.name}`),
      image: sprites?.artwork ?? sprites?.home ?? sprites?.front ?? null,
    }
  })
}
