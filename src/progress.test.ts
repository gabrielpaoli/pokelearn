import { expect, it, vi } from 'vitest'
import { clearProgress, readProgress, saveProgress } from './progress'
import type { CompletedPokemon } from './progress'

const entry: CompletedPokemon = {
  identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu', 'pikachu-rock-star'], region: 'Kanto',
  pokemon: {
    resourceId: 25, id: 25, name: 'Pikachu', formName: null,
    image: null, imageIsRepresentative: false, color: 'amarillo',
    types: ['eléctrico'], height: 40, weight: 6, description: null,
    category: null, habitat: null, generation: 'I',
  },
}

it('guarda y recupera las fichas completas y borra solo el progreso de la aplicación', () => {
  localStorage.clear()
  localStorage.setItem('otra-app', 'conservar')
  saveProgress([entry])
  expect(readProgress()).toEqual([entry])
  clearProgress()
  expect(readProgress()).toEqual([])
  expect(localStorage.getItem('otra-app')).toBe('conservar')
})

it('rechaza datos dañados sin reemplazarlos silenciosamente', () => {
  localStorage.clear()
  localStorage.setItem('pokelearn-progress-v1', '{"version":1,"completed":[{}]}')
  expect(() => readProgress()).toThrow()
  expect(localStorage.getItem('pokelearn-progress-v1')).toContain('{}')
})

it('propaga los errores de almacenamiento', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Sin espacio') })
  expect(() => saveProgress([entry])).toThrow('Sin espacio')
})
