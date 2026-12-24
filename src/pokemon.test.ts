import { describe, expect, it, vi } from 'vitest'
import { createQuestions, loadPokemon, normalizeAnswer, randomPokemon } from './pokemon'
import type { Pokemon } from './pokemon'

const pokemon: Pokemon = {
  resourceId: 1, id: 1, name: 'Bulbasaur', formName: null,
  image: 'https://example.com/1.png', imageIsRepresentative: false,
  color: 'verde', types: ['planta', 'veneno'], height: 70, weight: 6.9,
  description: 'Una semilla crece en su lomo.',
  category: 'Pokémon Semilla', habitat: 'pastizal', generation: 'I',
}

describe('respuestas y preguntas', () => {
  it('acepta mayúsculas, tildes y espacios externos sin aceptar nombres incompletos', () => {
    expect(normalizeAnswer('  FLABÉBÉ  ')).toBe(normalizeAnswer('flabebe'))
    expect(normalizeAnswer('Nidoran')).toBe(normalizeAnswer('Nidoran♀'))
    expect(normalizeAnswer('Mr Mime')).toBe(normalizeAnswer('Mr. Mime'))
    expect(normalizeAnswer('Farfetchd')).toBe(normalizeAnswer("Farfetch’d"))
    expect(normalizeAnswer('Bulba')).not.toBe(normalizeAnswer('Bulbasaur'))
  })

  it('combina dos preguntas clásicas y dos nuevas basadas en la ficha', () => {
    const answers: Record<string, string> = {
      '¿Cuál es el color de Bulbasaur?': 'verde',
      '¿Cuál de estos es un tipo de Bulbasaur?': 'planta',
      '¿Qué número tiene Bulbasaur en la Pokédex?': '1',
      '¿Cuánto mide Bulbasaur?': '70 cm',
      '¿Cuánto pesa Bulbasaur?': '6,9 kg',
      '¿De qué generación es Bulbasaur?': 'I',
      '¿Qué hábitat figura en la ficha de Bulbasaur?': 'pastizal',
      '¿Cuál es la categoría de Bulbasaur?': 'Pokémon Semilla',
    }
    let seed = 12345
    vi.spyOn(Math, 'random').mockImplementation(() => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    })
    const seen = new Set<string>()
    for (let round = 0; round < 100; round++) {
      const questions = createQuestions(pokemon)
      expect(questions).toHaveLength(4)
      expect(questions.filter((question) => Object.keys(answers).slice(0, 4).includes(question.prompt))).toHaveLength(2)
      for (const question of questions) {
        seen.add(question.prompt)
        expect(question.answer).toBe(answers[question.prompt])
        expect(question.options).toHaveLength(3)
        expect(new Set(question.options).size).toBe(3)
        expect(question.options).toContain(question.answer)
        if (question.prompt.includes('un tipo')) expect(question.options).not.toContain('veneno')
      }
    }
    expect(seen).toEqual(new Set(Object.keys(answers)))
  })

  it('omite hábitat y categoría si no están disponibles sin perder las otras preguntas', () => {
    const questions = createQuestions({ ...pokemon, habitat: null, category: null })
    expect(questions).toHaveLength(4)
    expect(questions.map((question) => question.answer)).toEqual(
      expect.arrayContaining(['6,9 kg', 'I']),
    )
    expect(questions.some((question) => /hábitat|categoría/.test(question.prompt))).toBe(false)
  })

  it('elige de todo el catálogo sin repetir la entrada anterior, incluso en los extremos', () => {
    const catalog = Array.from({ length: 1351 }, (_, index) => `pokemon-${index}`)
    for (const random of [0, 0.5, 0.999999]) {
      vi.spyOn(Math, 'random').mockReturnValue(random)
      for (const previous of catalog) {
        const selected = randomPokemon(catalog, previous)
        expect(catalog).toContain(selected)
        expect(selected).not.toBe(previous)
      }
    }
    vi.spyOn(Math, 'random').mockReturnValue(0.999999)
    expect(randomPokemon(catalog)).toBe('pokemon-1350')
    expect(randomPokemon(['solo'], 'solo')).toBe('solo')
    expect(() => randomPokemon([])).toThrow()
  })
})

describe('ficha de PokéAPI', () => {
  it.each([true, false])('traduce la ficha con descripción en español disponible: %s', async (hasSpanish) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => new Response(JSON.stringify(
      String(url).includes('pokemon-species')
        ? {
          id: 1, color: { name: 'green' }, habitat: { name: 'grassland' },
          generation: { name: 'generation-i' },
          genera: [{ genus: 'Pokémon Semilla', language: { name: 'es' } }],
          names: [{ name: 'Bulbasaur', language: { name: 'es' } }],
          varieties: [],
          flavor_text_entries: [
            { flavor_text: 'English text', language: { name: 'en' } },
            ...(hasSpanish ? [{ flavor_text: 'Una semilla\ncrece\fen su lomo.', language: { name: 'es' } }] : []),
          ],
        }
        : {
          id: 1, name: 'bulbasaur', height: 7, weight: 69, is_default: true,
          species: { url: 'https://pokeapi.co/api/v2/pokemon-species/1/' }, forms: [],
          sprites: { front_default: pokemon.image, other: { 'official-artwork': { front_default: null }, home: { front_default: null } } },
          types: [{ type: { name: 'grass' } }, { type: { name: 'poison' } }],
        },
    )))
    await expect(loadPokemon('bulbasaur', new AbortController().signal)).resolves.toEqual({
      ...pokemon, description: hasSpanish ? pokemon.description : null,
    })
  })

  it('propaga los errores HTTP para que la interfaz permita reintentar', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 503 }))
    await expect(loadPokemon('bulbasaur', new AbortController().signal)).rejects.toThrow('503')
  })

  it('carga una forma por su especie y usa su número nacional, tipo y nombre localizado', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const path = String(url)
      const data = path.includes('pokemon-species') ? {
        id: 386, color: { name: 'red' }, habitat: { name: 'rare' },
        generation: { name: 'generation-iii' }, genera: [],
        names: [{ name: 'Deoxys', language: { name: 'es' } }],
        flavor_text_entries: [], varieties: [],
      } : path.includes('pokemon-form') ? {
        form_name: 'attack', form_names: [{ name: 'Forma Ataque', language: { name: 'es' } }],
      } : {
        id: 10001, name: 'deoxys-attack', is_default: false,
        species: { url: 'https://pokeapi.co/api/v2/pokemon-species/386/' },
        forms: [{ url: 'https://pokeapi.co/api/v2/pokemon-form/10031/' }],
        height: 17, weight: 608, sprites: {
          front_default: 'https://example.com/form.png',
          other: { 'official-artwork': { front_default: null }, home: { front_default: null } },
        },
        types: [{ type: { name: 'psychic' } }],
      }
      return new Response(JSON.stringify(data))
    })
    const result = await loadPokemon('deoxys-attack', new AbortController().signal)
    expect(result).toMatchObject({
      resourceId: 10001, id: 386, name: 'Deoxys', formName: 'Forma Ataque',
      image: 'https://example.com/form.png', imageIsRepresentative: false, types: ['psíquico'],
      habitat: null, category: null, generation: 'III',
    })
    for (let i = 0; i < 20; i++) {
      const numberQuestion = createQuestions(result).find((question) => question.prompt.includes('número'))
      if (numberQuestion) expect(numberQuestion.answer).toBe('386')
    }
  })

  it('indica cuando la imagen pertenece a la forma habitual porque falta la de la forma elegida', async () => {
    const sprites = (image: string | null) => ({
      front_default: image, other: { 'official-artwork': { front_default: null }, home: { front_default: null } },
    })
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const path = String(url)
      const data = path.includes('pokemon-species') ? {
        id: 1007, color: { name: 'red' }, habitat: null,
        generation: { name: 'generation-ix' }, genera: [],
        names: [{ name: 'Koraidon', language: { name: 'es' } }],
        flavor_text_entries: [], varieties: [
          { is_default: true, pokemon: { url: 'https://pokeapi.co/api/v2/pokemon/koraidon/' } },
        ],
      } : path.includes('pokemon-form') ? {
        form_name: 'swimming-build', form_names: [],
      } : path.endsWith('/koraidon/') ? {
        sprites: sprites('https://example.com/default.png'),
      } : {
        id: 10266, name: 'koraidon-swimming-build', is_default: false,
        species: { url: 'https://pokeapi.co/api/v2/pokemon-species/1007/' },
        forms: [{ url: 'https://pokeapi.co/api/v2/pokemon-form/10266/' }],
        height: 25, weight: 3030, sprites: sprites(null),
        types: [{ type: { name: 'fighting' } }],
      }
      return new Response(JSON.stringify(data))
    })
    await expect(loadPokemon('koraidon-swimming-build', new AbortController().signal))
      .resolves.toMatchObject({
        id: 1007, formName: 'Forma swimming build',
        image: 'https://example.com/default.png', imageIsRepresentative: true,
      })
  })
})
