import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { readLocalExtras, saveLocalExtras } from './extras'
import type { ExtrasChange } from './extras'
import { GAMES, GamePlay, sentencesFor } from './games'
import type { Pokemon } from './pokemon'
import type { CompletedPokemon } from './progress'
import { soundsLike } from './speak'
import { traceIsGood } from './trace'
import { ParentNote, TrainerPage } from './trainer'

vi.mock('./celebration', () => ({ celebrate: vi.fn(), playCry: vi.fn(), Confetti: () => null }))
vi.mock('./catalog', () => ({ loadCatalog: vi.fn().mockResolvedValue([]) }))

const completed: CompletedPokemon[] = ['Pikachu', 'Eevee', 'Snorlax'].map((name, index) => ({
  identifier: name, species: name, varieties: [name], region: 'Kanto',
  pokemon: {
    resourceId: index + 1, id: index + 1, name, formName: null, image: null, imageIsRepresentative: false,
    color: 'amarillo', types: ['normal'], height: 40, weight: 6, description: null,
    category: null, habitat: null, generation: 'I',
  } satisfies Pokemon,
}))

function play(id: string) {
  render(<GamePlay game={GAMES.find((game) => game.id === id)!} completed={completed}
    companionId={null} renderFacts={() => null} />)
  return userEvent.setup()
}

beforeEach(() => localStorage.clear())

it('memotest: se gana al unir cada nombre con su imagen', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  play('memotest')
  const card = (index: number) => screen.getByRole('button', { name: new RegExp(`^Carta ${index}($|:)`) })
  const contents = new Map<string, number>()
  for (let index = 1; index <= 6; index++) {
    const button = card(index)
    if (button.hasAttribute('disabled')) continue
    fireEvent.click(button)
    contents.set(card(index).getAttribute('aria-label')!.split(': ')[1]!, index)
  }
  for (const { pokemon } of completed) {
    for (const side of ['imagen de', 'nombre']) {
      const button = screen.queryByRole('button', { name: new RegExp(`^Carta ${contents.get(`${side} ${pokemon.name}`)}($|:)`) })
      if (button) fireEvent.click(button)
    }
  }
  expect(screen.getByRole('heading', { name: '¡Encontraste todas las parejas!' })).toBeVisible()
  vi.restoreAllMocks()
})

it('ordenar: acepta la oración solo en el orden correcto', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const user = play('ordenar')
  const tiles = within(screen.getByRole('group', { name: 'Palabras para ordenar' })).getAllByRole('button')
  const name = tiles.map((tile) => tile.textContent!).find((word) => completed.some((entry) => entry.pokemon.name === word))!
  const entry = completed.find((item) => item.pokemon.name === name)!
  const words = sentencesFor(entry.pokemon)
    .map((sentence) => sentence.words)
    .find((sentence) => sentence.length === tiles.length && sentence.every((word) => tiles.some((tile) => tile.textContent === word)))!
  for (const word of words) {
    await user.click(tiles.find((tile) => tile.textContent === word && !tile.hasAttribute('disabled'))!)
  }
  expect(screen.getByText('¡Muy bien!')).toBeVisible()
  vi.restoreAllMocks()
})

it('batalla: cinco respuestas correctas ganan', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const user = play('batalla')
  for (let hit = 0; hit < 5; hit++) {
    for (const option of within(screen.getByRole('group', { name: 'Opciones de respuesta' })).getAllByRole('button')) {
      await user.click(option)
      if (option.hasAttribute('disabled') || !option.isConnected) break
    }
    if (hit < 4) await user.click(screen.getByRole('button', { name: /Siguiente golpe/ }))
  }
  expect(screen.getByRole('heading', { name: /ganó la batalla/ })).toBeVisible()
  vi.restoreAllMocks()
})

it('el mensaje de los padres se escribe tras la cuenta y aparece al ganar', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const user = userEvent.setup()
  const store = {
    readExtras: () => readLocalExtras('ana'),
    saveExtras: (change: ExtrasChange) => saveLocalExtras('ana', change),
  }
  const { unmount } = render(<TrainerPage store={store} completed={completed} badges={[]} />)
  expect(screen.queryByLabelText('Tu mensaje')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText(/6 × 6/), '36')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  await user.type(screen.getByLabelText('Tu mensaje'), '¡Genia!')
  unmount()
  render(<ParentNote store={store} />)
  expect(screen.getByText(/¡Genia!/)).toBeVisible()
  vi.restoreAllMocks()
})

it('reconoce nombres con pequeños errores, pero no otros distintos', () => {
  expect(soundsLike('pica chu', 'Pikachu')).toBe(true)
  expect(soundsLike('es un eevee', 'Eevee')).toBe(true)
  expect(soundsLike('perro', 'Pikachu')).toBe(false)
})

it('trazado: exige cubrir la letra sin pintar todo alrededor', () => {
  const pixels = (...alphas: number[]) => new Uint8ClampedArray(alphas.flatMap((alpha) => [0, 0, 0, alpha]))
  const guide = pixels(255, 255, 0, 0, 0, 0)
  expect(traceIsGood(guide, pixels(255, 255, 0, 0, 0, 0))).toBe(true)
  expect(traceIsGood(guide, pixels(0, 0, 0, 0, 0, 0))).toBe(false)
  expect(traceIsGood(guide, pixels(255, 255, 255, 255, 255, 255))).toBe(false)
})
