import { afterEach, expect, it, vi } from 'vitest'
import { loadCatalog } from './catalog'

afterEach(() => vi.unstubAllGlobals())

it('agrupa cada variedad por la generación de su especie y conserva las imágenes disponibles', async () => {
  const species = {
    id: 25, name: 'pikachu', generation: { id: 1, region: { name: 'kanto' } },
    pokemonspeciesnames: [{ name: 'Pikachu' }],
  }
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ data: { pokemon: [
      { id: 25, name: 'pikachu', is_default: true, pokemonspecy: species,
        pokemonsprites: [{ artwork: 'imagen', home: null, front: null }], pokemonforms: [] },
      { id: 10080, name: 'pikachu-rock-star', is_default: false, pokemonspecy: species,
        pokemonsprites: [], pokemonforms: [{ form_name: 'rock-star', pokemonformnames: [] }] },
    ] } }),
  })
  vi.stubGlobal('fetch', fetchMock)
  const signal = new AbortController().signal
  expect(await loadCatalog(signal)).toEqual([
    { identifier: 'pikachu', region: 'Kanto', generation: 1, id: 25, name: 'Pikachu', formName: null, image: 'imagen' },
    { identifier: 'pikachu-rock-star', region: 'Kanto', generation: 1, id: 25, name: 'Pikachu', formName: 'Forma rock star', image: null },
  ])
  expect(fetchMock.mock.calls[0]![1].signal).toBe(signal)
})

it('informa errores de GraphQL en lugar de mostrar un catálogo incompleto', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
    ok: true, json: async () => ({ errors: [{ message: 'Error de consulta' }] }),
  }))
  await expect(loadCatalog(new AbortController().signal)).rejects.toThrow('Error de consulta')
})
