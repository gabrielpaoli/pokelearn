import { expect, it, vi } from 'vitest'
import { createAdventureLoader } from './adventure'
import type { Selection } from './adventure'
import type { CompletedPokemon } from './progress'
import type { Pokemon } from './pokemon'

const pokemon: Pokemon = {
  resourceId: 25, id: 25, name: 'Pikachu', formName: null,
  image: null, imageIsRepresentative: false, color: 'amarillo',
  types: ['eléctrico'], height: 40, weight: 6, description: null,
  category: null, habitat: null, generation: 'I',
}

function complete(selection: Selection): CompletedPokemon {
  return {
    identifier: selection.identifier, species: selection.species,
    varieties: selection.varieties, region: selection.region.name, pokemon,
  }
}

it('completa cada forma una sola vez, avanza por región y se detiene al terminar todas', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const responses: Record<string, unknown> = {
    'https://pokeapi.co/api/v2/generation?limit=100': {
      next: 'https://pokeapi.co/next', results: [{ name: 'generation-ii', url: 'https://pokeapi.co/api/v2/generation/2/' }],
    },
    'https://pokeapi.co/next': {
      next: null, results: [{ name: 'generation-i', url: 'https://pokeapi.co/api/v2/generation/1/' }],
    },
    'https://pokeapi.co/api/v2/generation/1/': {
      main_region: { name: 'kanto' }, pokemon_species: [{ name: 'pikachu' }],
    },
    'https://pokeapi.co/api/v2/generation/2/': {
      main_region: { name: 'johto' }, pokemon_species: [{ name: 'chikorita' }],
    },
    'https://pokeapi.co/api/v2/pokemon-species/pikachu': {
      varieties: [{ pokemon: { name: 'pikachu' } }, { pokemon: { name: 'pikachu-rock-star' } }],
    },
    'https://pokeapi.co/api/v2/pokemon-species/chikorita': {
      varieties: [{ pokemon: { name: 'chikorita' } }],
    },
  }
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const data = responses[String(url)]
    if (!data) return new Response('', { status: 404 })
    return new Response(JSON.stringify(data))
  })
  const findNext = createAdventureLoader()
  const signal = new AbortController().signal
  const completed: CompletedPokemon[] = []
  for (const [region, identifier] of [
    ['Kanto', 'pikachu'], ['Kanto', 'pikachu-rock-star'], ['Johto', 'chikorita'],
  ]) {
    const selection = await findNext(completed, signal)
    expect(selection).not.toBeNull()
    expect(selection?.region.name).toBe(region)
    expect(selection?.identifier).toBe(identifier)
    completed.push(complete(selection!))
  }
  expect(await findNext(completed, signal)).toBeNull()
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/generation/1/'))).toHaveLength(1)
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/generation/2/'))).toHaveLength(1)
})

it('propaga errores de PokéAPI para permitir un reintento', async () => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 503 }))
  await expect(createAdventureLoader()([], new AbortController().signal)).rejects.toThrow('503')
})
