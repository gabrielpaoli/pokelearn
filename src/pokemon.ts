export interface Pokemon {
  resourceId: number
  id: number
  name: string
  formName: string | null
  image: string | null
  imageIsRepresentative: boolean
  color: string
  types: string[]
  height: number
  weight: number
  description: string | null
  category: string | null
  habitat: string | null
  generation: string
}

interface PokemonResponse {
  id: number
  name: string
  is_default: boolean
  species: { url: string }
  forms: { url: string }[]
  height: number
  weight: number
  sprites: {
    front_default: string | null
    other: {
      'official-artwork': { front_default: string | null }
      home: { front_default: string | null }
    }
  }
  types: { type: { name: string } }[]
}

interface SpeciesResponse {
  id: number
  color: { name: string }
  habitat: { name: string } | null
  generation: { name: string }
  names: { name: string; language: { name: string } }[]
  genera: { genus: string; language: { name: string } }[]
  flavor_text_entries: { flavor_text: string; language: { name: string } }[]
  varieties: { is_default: boolean; pokemon: { url: string } }[]
}

interface FormResponse {
  form_name: string
  form_names: { name: string; language: { name: string } }[]
}

const colors: Record<string, string> = {
  black: 'negro', blue: 'azul', brown: 'marrón', gray: 'gris',
  green: 'verde', pink: 'rosa', purple: 'violeta', red: 'rojo',
  white: 'blanco', yellow: 'amarillo',
}

const types: Record<string, string> = {
  normal: 'normal', fire: 'fuego', water: 'agua', electric: 'eléctrico',
  grass: 'planta', ice: 'hielo', fighting: 'lucha', poison: 'veneno',
  ground: 'tierra', flying: 'volador', psychic: 'psíquico', bug: 'bicho',
  rock: 'roca', ghost: 'fantasma', dragon: 'dragón', dark: 'siniestro',
  steel: 'acero', fairy: 'hada',
}

const habitats: Record<string, string> = {
  cave: 'cueva', forest: 'bosque', grassland: 'pastizal', mountain: 'montaña',
  'rough-terrain': 'terreno escarpado', sea: 'mar', urban: 'ciudad',
  'waters-edge': 'orilla del agua',
}

const categories = ['Pokémon Semilla', 'Pokémon Ratón', 'Pokémon Dragón', 'Pokémon Pez', 'Pokémon Ave']
const generations = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

export const colorNames = Object.values(colors)
export const typeNames = Object.values(types)

export function formatWeight(weight: number): string {
  return `${weight.toLocaleString('es')} kg`
}

export function normalizeAnswer(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es').replace(/[^\p{L}\p{N}]/gu, '')
}

export function randomPokemon(catalog: string[], previous?: string): string {
  if (!catalog.length) throw new Error('El catálogo de Pokémon está vacío.')
  const previousIndex = previous === undefined ? -1 : catalog.indexOf(previous)
  const excludePrevious = previousIndex >= 0 && catalog.length > 1
  const candidate = Math.floor(Math.random() * (catalog.length - (excludePrevious ? 1 : 0)))
  return catalog[excludePrevious && candidate >= previousIndex ? candidate + 1 : candidate]!
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`PokeAPI respondió con el código ${response.status}.`)
  return response.json()
}

function pokemonImage(pokemon: PokemonResponse): string | null {
  return pokemon.sprites.other['official-artwork'].front_default
    ?? pokemon.sprites.other.home.front_default
    ?? pokemon.sprites.front_default
}

export async function loadPokemon(identifier: string, signal: AbortSignal): Promise<Pokemon> {
  const pokemon = await fetchJson<PokemonResponse>(
    `https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(identifier)}`, signal,
  )
  const formUrl = !pokemon.is_default ? pokemon.forms[0]?.url : undefined
  const [species, form] = await Promise.all([
    fetchJson<SpeciesResponse>(pokemon.species.url, signal),
    formUrl ? fetchJson<FormResponse>(formUrl, signal) : Promise.resolve(null),
  ])
  const color = colors[species.color.name]
  const translatedTypes = pokemon.types.map(({ type }) => types[type.name])
  let image = pokemonImage(pokemon)
  let imageIsRepresentative = false
  if (!image && !pokemon.is_default) {
    const defaultUrl = species.varieties.find((variety) => variety.is_default)?.pokemon.url
    if (defaultUrl) {
      const defaultPokemon = await fetchJson<PokemonResponse>(defaultUrl, signal)
      image = pokemonImage(defaultPokemon)
      imageIsRepresentative = image !== null
    }
  }
  if (!color || translatedTypes.length === 0 ||
      translatedTypes.some((type) => !type)) {
    throw new Error('La ficha del Pokémon está incompleta.')
  }
  const habitatName = species.habitat?.name
  const habitat = habitatName && habitatName !== 'rare' ? habitats[habitatName] : null
  const generation = /^generation-([ivxlcdm]+)$/.exec(species.generation.name)?.[1]?.toUpperCase()
  if ((habitatName && habitatName !== 'rare' && !habitat) || !generation) {
    throw new Error('La ficha contiene un hábitat o una generación desconocidos.')
  }
  const description = species.flavor_text_entries.find(
    (entry) => entry.language.name === 'es',
  )?.flavor_text.replace(/[\n\f\r]+/g, ' ').replace(/\s+/g, ' ').trim() ?? null
  return {
    resourceId: pokemon.id,
    id: species.id,
    name: species.names.find((entry) => entry.language.name === 'es')?.name ?? pokemon.name,
    formName: form
      ? form.form_names.find((entry) => entry.language.name === 'es')?.name
        ?? (form.form_name ? `Forma ${form.form_name.replace(/-/g, ' ')}` : 'Forma especial')
      : null,
    image,
    imageIsRepresentative,
    color,
    types: translatedTypes.filter((type): type is string => Boolean(type)),
    height: pokemon.height * 10,
    weight: pokemon.weight / 10,
    description,
    category: species.genera.find((entry) => entry.language.name === 'es')?.genus ?? null,
    habitat: habitat ?? null,
    generation,
  }
}

export interface Question {
  prompt: string
  answer: string
  options: string[]
  hint: string
}

export function shuffle<T>(choices: T[]): T[] {
  for (let index = choices.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    const current = choices[index]!
    choices[index] = choices[other]!
    choices[other] = current
  }
  return choices
}

function optionsFor(answer: string, alternatives: string[]): string[] {
  const distractors = shuffle([...new Set(alternatives)].filter((value) => value !== answer))
  return shuffle([answer, ...distractors.slice(0, 2)])
}

export function createQuestions(pokemon: Pokemon): Question[] {
  const primaryType = pokemon.types[0]!
  const basicQuestions: Question[] = [
    {
      prompt: `¿Cuál es el color de ${pokemon.name}?`,
      answer: pokemon.color,
      options: optionsFor(pokemon.color, Object.values(colors)),
      hint: `En su ficha dice: color ${pokemon.color}.`,
    },
    {
      prompt: `¿Cuál de estos es un tipo de ${pokemon.name}?`,
      answer: primaryType,
      options: optionsFor(primaryType, Object.values(types).filter(
        (type) => !pokemon.types.includes(type),
      )),
      hint: `Sus tipos son: ${pokemon.types.join(' y ')}.`,
    },
    {
      prompt: `¿Qué número tiene ${pokemon.name} en la Pokédex?`,
      answer: String(pokemon.id),
      options: optionsFor(String(pokemon.id), [String(pokemon.id + 1), String(pokemon.id + 10)]),
      hint: `Buscá el número en su ficha: ${pokemon.id}.`,
    },
    {
      prompt: `¿Cuánto mide ${pokemon.name}?`,
      answer: `${pokemon.height} cm`,
      options: optionsFor(`${pokemon.height} cm`, [
        `${pokemon.height + 20} cm`, `${pokemon.height + 50} cm`,
      ]),
      hint: `En su ficha dice: mide ${pokemon.height} cm.`,
    },
  ]
  const weight = formatWeight(pokemon.weight)
  const extraQuestions: Question[] = [
    {
      prompt: `¿Cuánto pesa ${pokemon.name}?`,
      answer: weight,
      options: optionsFor(weight, [formatWeight(pokemon.weight + 1), formatWeight(pokemon.weight + 10)]),
      hint: `En su ficha dice: pesa ${weight}.`,
    },
    {
      prompt: `¿De qué generación es ${pokemon.name}?`,
      answer: pokemon.generation,
      options: optionsFor(pokemon.generation, generations),
      hint: `En su ficha dice: generación ${pokemon.generation}.`,
    },
  ]
  if (pokemon.habitat) {
    extraQuestions.push({
      prompt: `¿Qué hábitat figura en la ficha de ${pokemon.name}?`,
      answer: pokemon.habitat,
      options: optionsFor(pokemon.habitat, Object.values(habitats)),
      hint: `En su ficha dice: hábitat ${pokemon.habitat}.`,
    })
  }
  if (pokemon.category) {
    extraQuestions.push({
      prompt: `¿Cuál es la categoría de ${pokemon.name}?`,
      answer: pokemon.category,
      options: optionsFor(pokemon.category, categories),
      hint: `En su ficha dice: ${pokemon.category}.`,
    })
  }
  return shuffle([
    ...shuffle(basicQuestions).slice(0, 2),
    ...shuffle(extraQuestions).slice(0, 2),
  ])
}
