import type { Pokemon } from './pokemon'

export interface CompletedPokemon {
  identifier: string
  species: string
  varieties: string[]
  region: string
  pokemon: Pokemon
}

const storageKey = 'pokelearn-progress-v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringOrNull(value: unknown): value is string | null {
  return typeof value === 'string' || value === null
}

function isPokemon(value: unknown): value is Pokemon {
  return isRecord(value) &&
    typeof value.resourceId === 'number' && Number.isFinite(value.resourceId) &&
    typeof value.id === 'number' && Number.isFinite(value.id) &&
    typeof value.name === 'string' && isStringOrNull(value.formName) &&
    isStringOrNull(value.image) && typeof value.imageIsRepresentative === 'boolean' &&
    typeof value.color === 'string' && Array.isArray(value.types) &&
    value.types.length > 0 && value.types.every((type: unknown) => typeof type === 'string') &&
    typeof value.height === 'number' && Number.isFinite(value.height) &&
    typeof value.weight === 'number' && Number.isFinite(value.weight) &&
    isStringOrNull(value.description) && isStringOrNull(value.category) &&
    isStringOrNull(value.habitat) && typeof value.generation === 'string'
}

function isCompletedPokemon(value: unknown): value is CompletedPokemon {
  return isRecord(value) &&
    typeof value.identifier === 'string' && value.identifier.length > 0 &&
    typeof value.species === 'string' && value.species.length > 0 &&
    typeof value.region === 'string' && value.region.length > 0 &&
    Array.isArray(value.varieties) && value.varieties.length > 0 &&
    value.varieties.every((name: unknown) => typeof name === 'string') &&
    value.varieties.includes(value.identifier) && isPokemon(value.pokemon)
}

export function parseProgress(saved: string | null): CompletedPokemon[] {
  if (saved === null) return []
  const data: unknown = JSON.parse(saved)
  if (!isRecord(data) || data.version !== 1 || !Array.isArray(data.completed) ||
      !data.completed.every(isCompletedPokemon) ||
      new Set(data.completed.map((entry) => entry.identifier)).size !== data.completed.length) {
    throw new Error('El progreso guardado tiene un formato desconocido.')
  }
  return data.completed
}

export function readProgress(): CompletedPokemon[] {
  return parseProgress(localStorage.getItem(storageKey))
}

export function saveProgress(completed: CompletedPokemon[]): void {
  localStorage.setItem(storageKey, JSON.stringify({ version: 1, completed }))
}

export function clearProgress(): void {
  localStorage.removeItem(storageKey)
}
