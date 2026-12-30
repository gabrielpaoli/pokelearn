import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import App from './App'
import { loadPokemon } from './pokemon'
import { loadCatalog } from './catalog'
import { celebrate } from './celebration'
import type { Pokemon } from './pokemon'
import type { Selection } from './adventure'
import type { CompletedPokemon } from './progress'
import { saveProgress } from './progress'

const { findNext } = vi.hoisted(() => ({
  findNext: vi.fn<(completed: CompletedPokemon[], signal: AbortSignal) => Promise<Selection | null>>(),
}))

vi.mock('./pokemon', async (importOriginal) => {
  const original = await importOriginal<typeof import('./pokemon')>()
  return { ...original, loadPokemon: vi.fn() }
})

vi.mock('./adventure', async (importOriginal) => {
  const original = await importOriginal<typeof import('./adventure')>()
  return { ...original, createAdventureLoader: () => findNext }
})

vi.mock('./catalog', () => ({ loadCatalog: vi.fn() }))

vi.mock('./celebration', () => ({ celebrate: vi.fn(), playCry: vi.fn(), Confetti: () => null }))

const pokemon: Pokemon = {
  resourceId: 25, id: 25, name: 'Pikachu', formName: null,
  image: 'https://example.com/pikachu.png', imageIsRepresentative: false,
  color: 'amarillo', types: ['eléctrico'], height: 40, weight: 6,
  description: 'Almacena electricidad en sus mejillas.',
  category: 'Pokémon Ratón', habitat: 'bosque', generation: 'I',
}

function currentAnswer(): string {
  const prompt = screen.getByRole('heading', { level: 2, name: /[¿?]/ }).textContent
  const answers: Record<string, string> = {
    '¿Cuál es el color de Pikachu?': 'amarillo',
    '¿Cuál de estos es un tipo de Pikachu?': 'eléctrico',
    '¿Qué número tiene Pikachu en la Pokédex?': '25',
    '¿Cuánto mide Pikachu?': '40 cm',
    '¿Cuánto pesa Pikachu?': '6 kg',
    '¿De qué generación es Pikachu?': 'I',
    '¿Qué hábitat figura en la ficha de Pikachu?': 'bosque',
    '¿Cuál es la categoría de Pikachu?': 'Pokémon Ratón',
  }
  if (!prompt || !answers[prompt]) throw new Error(`Pregunta desconocida: ${prompt}`)
  return answers[prompt]
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  localStorage.clear()
  localStorage.setItem('pokelearn-write-mode', 'keyboard')
  vi.mocked(loadPokemon).mockReset().mockResolvedValue(pokemon)
  vi.mocked(loadCatalog).mockReset().mockResolvedValue([
    { identifier: 'pikachu', region: 'Kanto', generation: 1, id: 25, name: 'Pikachu', formName: null, image: pokemon.image },
    { identifier: 'pikachu-rock-star', region: 'Kanto', generation: 1, id: 25, name: 'Pikachu', formName: 'Estrella Rock', image: null },
    { identifier: 'chikorita', region: 'Johto', generation: 2, id: 152, name: 'Chikorita', formName: null, image: null },
  ])
  findNext.mockReset().mockImplementation(async (completed) => {
    const species = completed.some((entry) => entry.identifier === 'pikachu') ? 'arbok' : 'pikachu'
    return {
      region: { name: 'Kanto', species: ['pikachu', 'arbok'] },
      species, identifier: species, varieties: [species],
    }
  })
  vi.spyOn(Math, 'random').mockReturnValue(0)
})

it('exige el nombre y todas las respuestas correctas antes de avanzar a otro Pokémon', async () => {
  const user = userEvent.setup()
  render(<App />)
  const input = await screen.findByRole('textbox', { name: 'Escribí su nombre' })
  expect(screen.getByRole('button', { name: /Comprobar nombre/ })).toBeDisabled()
  await user.type(input, 'pika')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  expect(screen.getByText(/¡Casi!/)).toBeVisible()
  expect(screen.queryByText(pokemon.description!)).not.toBeInTheDocument()
  await user.clear(input)
  await user.type(input, '  PIKACHU  ')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  expect(screen.getByText(pokemon.description!)).toBeVisible()
  expect(screen.getByText('40 cm')).toBeVisible()
  expect(screen.getByText('Pokémon Ratón')).toBeVisible()
  expect(screen.getByText('bosque')).toBeVisible()
  await user.click(screen.getByRole('button', { name: /Vamos a las preguntas/ }))
  expect(screen.queryByRole('button', { name: /Conocer otro/ })).not.toBeInTheDocument()
  const wrongOption = within(screen.getByRole('group', { name: 'Opciones de respuesta' }))
    .getAllByRole('button').find((button) => !button.textContent?.startsWith(currentAnswer()))!
  await user.click(wrongOption)
  expect(screen.getByText(/Probemos otra vez/)).toBeVisible()
  expect(screen.queryByRole('button', { name: /Siguiente pregunta/ })).not.toBeInTheDocument()
  await user.click(screen.getByText('Volver a leer su ficha'))
  expect(screen.getByText(pokemon.description!)).toBeVisible()

  for (let index = 0; index < 4; index++) {
    const answer = currentAnswer()
    await user.click(screen.getByRole('button', { name: answer }))
    if (index < 3) {
      expect(screen.getByRole('button', { name: answer })).toBeDisabled()
      expect(screen.getByLabelText('0 Pokémon capturados')).toBeVisible()
      await user.click(screen.getByRole('button', { name: /Siguiente pregunta/ }))
    }
  }
  expect(screen.getByRole('heading', { name: '¡Capturaste a Pikachu!' })).toBeVisible()
  expect(screen.getByLabelText('1 Pokémon capturado')).toBeVisible()
  expect(celebrate).toHaveBeenCalledWith(25, 25)
  await user.click(screen.getByRole('link', { name: 'Ver mi equipo →' }))
  expect(await screen.findByRole('heading', { name: 'Pokémon capturados' })).toBeVisible()
  expect(screen.getByRole('img', { name: 'Pokémon Pikachu' })).toBeVisible()
  await user.click(screen.getByRole('link', { name: /Pikachu.*Ver ficha/ }))
  expect(await screen.findByRole('heading', { name: 'Pikachu.' })).toBeVisible()
  expect(window.location.hash).toBe('#/equipo/pikachu')
  expect(screen.getByText(pokemon.description!)).toBeVisible()
  await user.click(screen.getByRole('link', { name: '← Volver a mi equipo' }))
  expect(await screen.findByRole('heading', { name: 'Pokémon capturados' })).toBeVisible()
  await user.click(screen.getByRole('link', { name: '← Volver a la aventura' }))
  expect(await screen.findByRole('heading', { name: '¡Capturaste a Pikachu!' })).toBeVisible()
  vi.mocked(loadPokemon).mockResolvedValue({ ...pokemon, resourceId: 24, id: 24, name: 'Arbok' })
  await user.click(screen.getByRole('button', { name: /Conocer otro Pokémon/ }))
  expect(await screen.findByRole('heading', { name: 'Arbok' })).toBeVisible()
  expect(screen.getByRole('textbox')).toHaveValue('')
  expect(screen.getByLabelText('1 Pokémon capturado')).toBeVisible()
  expect(vi.mocked(loadPokemon).mock.calls[1]![0]).toBe('arbok')
})

it('por defecto arma el nombre tocando letras y permite corregirlo', async () => {
  localStorage.removeItem('pokelearn-write-mode')
  const user = userEvent.setup()
  render(<App />)
  const tiles = within(await screen.findByRole('group', { name: 'Letras para armar el nombre' }))
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  const tap = async (letters: string) => {
    for (const letter of letters) {
      await user.click(tiles.getAllByRole('button', { name: letter }).find((tile) => !tile.hasAttribute('disabled'))!)
    }
  }
  const check = screen.getByRole('button', { name: /Comprobar nombre/ })
  await tap('Pikauh')
  expect(check).toBeDisabled()
  await tap('c')
  await user.click(check)
  expect(screen.getByText(/¡Casi!/)).toBeVisible()
  for (let index = 0; index < 3; index++) await user.click(screen.getByRole('button', { name: /Borrar letra/ }))
  await tap('chu')
  await user.click(check)
  expect(screen.getByText(pokemon.description!)).toBeVisible()
})

it('muestra el error de red y reintenta la carga del mismo Pokémon', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(loadPokemon).mockRejectedValueOnce(new Error('Sin conexión'))
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Revisá tu conexión')
  await user.click(screen.getByRole('button', { name: /Volver a intentar/ }))
  expect(await screen.findByRole('textbox')).toBeVisible()
  expect(vi.mocked(loadPokemon).mock.calls.map(([id]) => id)).toEqual(['pikachu', 'pikachu'])
})

it('permite reintentar si falla la carga de la región', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  findNext.mockRejectedValueOnce(new Error('Sin conexión'))
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Revisá tu conexión')
  expect(loadPokemon).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: /Volver a intentar/ }))
  expect(await screen.findByRole('textbox')).toBeVisible()
  expect(findNext).toHaveBeenCalledTimes(2)
})

it('recupera la colección al volver y permite cancelar o confirmar el reinicio', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<App />)
  await user.type(await screen.findByRole('textbox'), 'Pikachu')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  await user.click(screen.getByRole('button', { name: /Vamos a las preguntas/ }))
  for (let index = 0; index < 4; index++) {
    await user.click(screen.getByRole('button', { name: currentAnswer() }))
    if (index < 3) await user.click(screen.getByRole('button', { name: /Siguiente pregunta/ }))
  }
  unmount()
  vi.mocked(loadPokemon).mockResolvedValue({ ...pokemon, resourceId: 24, id: 24, name: 'Arbok' })
  render(<App />)
  expect(await screen.findByRole('heading', { name: 'Arbok' })).toBeVisible()
  expect(screen.getByLabelText('1 Pokémon capturado')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Mi equipo' }))
  await screen.findByRole('heading', { name: 'Pokémon capturados' })
  expect(screen.getByRole('link', { name: /Pikachu.*Ver ficha/ })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Reiniciar progreso' }))
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  expect(screen.getByLabelText('1 Pokémon capturado')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Reiniciar progreso' }))
  vi.mocked(loadPokemon).mockResolvedValue(pokemon)
  await user.click(screen.getByRole('button', { name: 'Sí, borrar y reiniciar' }))
  expect(screen.getByLabelText('0 Pokémon capturados')).toBeVisible()
  expect(screen.getByText(/Todavía no capturaste ningún Pokémon/)).toBeVisible()
  await user.click(screen.getByRole('link', { name: '← Volver a la aventura' }))
  expect(await screen.findByRole('heading', { name: 'Pikachu' })).toBeVisible()
  expect(vi.mocked(loadPokemon).mock.calls.at(-1)?.[0]).toBe('pikachu')
})

it('muestra las imágenes y fichas guardadas agrupadas por región al abrir el equipo directamente', async () => {
  const entry: CompletedPokemon = {
    identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu'], region: 'Kanto', pokemon,
  }
  saveProgress([
    entry,
    {
      ...entry, identifier: 'chikorita', species: 'chikorita', varieties: ['chikorita'], region: 'Johto',
      pokemon: { ...pokemon, id: 152, resourceId: 152, name: 'Chikorita', image: null, description: 'Un Pokémon hoja.' },
    },
  ])
  window.history.replaceState(null, '', '/#/equipo')
  const user = userEvent.setup()
  render(<App />)
  const kanto = screen.getByRole('region', { name: 'Región Kanto' })
  const johto = screen.getByRole('region', { name: 'Región Johto' })
  expect(within(kanto).getByRole('img', { name: 'Pokémon Pikachu' })).toBeVisible()
  expect(within(johto).getByText('Chikorita')).toBeVisible()
  expect(within(johto).getByText('Imagen no disponible')).toBeVisible()
  expect(within(kanto).queryByText(pokemon.description!)).not.toBeInTheDocument()
  await user.click(within(kanto).getByText('Pikachu'))
  expect(await screen.findByText(pokemon.description!)).toBeVisible()
  expect(screen.queryByRole('region', { name: 'Región Kanto' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: '← Volver a mi equipo' }))
  const johtoAgain = await screen.findByRole('region', { name: 'Región Johto' })
  await user.click(within(johtoAgain).getByText('Chikorita'))
  expect(await screen.findByText('Un Pokémon hoja.')).toBeVisible()
  expect(screen.getByText(/No pudimos cargar la imagen de Chikorita/)).toBeVisible()
})

it('muestra en Mis capturas solo los capturados y vuelve ahí desde la ficha', async () => {
  saveProgress([{ identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu', 'pikachu-rock-star'], region: 'Kanto', pokemon }])
  window.history.replaceState(null, '', '/#/capturas')
  const user = userEvent.setup()
  render(<App />)
  expect(screen.getByRole('link', { name: 'Mis capturas' })).toHaveAttribute('aria-current', 'page')
  expect(screen.queryByText('Sin capturar')).not.toBeInTheDocument()
  expect(await screen.findByText('1 de 2')).toBeVisible()
  expect(screen.getByText('Faltan 9')).toBeVisible()
  await user.click(within(screen.getByRole('region', { name: 'Región Kanto' })).getByText('Pikachu'))
  expect(await screen.findByText(pokemon.description!)).toBeVisible()
  await user.click(screen.getByRole('link', { name: '← Volver a mis capturas' }))
  expect(await screen.findByRole('heading', { name: 'Mis capturas.' })).toBeVisible()
})

it('permite elegir un compañero que aparece en la aventura y anuncia la medalla ganada', async () => {
  const saved = Array.from({ length: 9 }, (_, index) => ({
    identifier: `amigo-${index}`, species: `amigo-${index}`, varieties: [`amigo-${index}`], region: 'Kanto',
    pokemon: { ...pokemon, id: index + 1, name: `Amigo ${index}` },
  }))
  saveProgress(saved)
  window.history.replaceState(null, '', '/#/capturas/amigo-0')
  const user = userEvent.setup()
  render(<App />)
  await user.click(screen.getByRole('button', { name: /Elegir como compañero/ }))
  await user.click(screen.getByRole('link', { name: 'Aventura' }))
  expect(await screen.findByRole('img', { name: 'Tu compañero Amigo 0' })).toBeVisible()
  await user.type(await screen.findByRole('textbox'), 'Pikachu')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  await user.click(screen.getByRole('button', { name: /Vamos a las preguntas/ }))
  for (let index = 0; index < 4; index++) {
    await user.click(screen.getByRole('button', { name: currentAnswer() }))
    if (index < 3) await user.click(screen.getByRole('button', { name: /Siguiente pregunta/ }))
  }
  expect(screen.getByText(/Ganaste la medalla: 10 capturas/)).toBeVisible()
  expect(screen.queryByText(/medalla: Región/)).not.toBeInTheDocument()
})

it('abre el gimnasio con tres Pokémon del tipo y entrega la medalla al superar el desafío', async () => {
  saveProgress(['Uno', 'Dos', 'Tres'].map((name, index) => ({
    identifier: name, species: name, varieties: [name], region: 'Kanto',
    pokemon: { ...pokemon, id: index + 1, name },
  })))
  window.history.replaceState(null, '', '/#/capturas')
  const user = userEvent.setup()
  render(<App />)
  expect(screen.queryByRole('link', { name: '¡Desafiar a Misty!' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: '¡Desafiar a Teniente Surge!' }))
  await screen.findByText('PREGUNTA 1 DE 5')
  for (let index = 0; index < 5; index++) {
    const options = within(screen.getByRole('group', { name: 'Opciones de respuesta' })).getAllByRole('button')
    for (const option of options) {
      if (option.hasAttribute('disabled')) break
      await user.click(option)
      if (screen.queryByText(/¡Ganaste la medalla Trueno!/)) break
    }
    if (index < 4) await user.click(screen.getByRole('button', { name: /Siguiente pregunta/ }))
  }
  expect(screen.getByText('¡Ganaste la medalla Trueno!')).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Ver mis medallas →' }))
  expect(await screen.findByRole('link', { name: '✓ Ganada' })).toBeVisible()
})

it('conserva la pregunta en curso al visitar el equipo y volver', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.type(await screen.findByRole('textbox'), 'Pikachu')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  await user.click(screen.getByRole('button', { name: /Vamos a las preguntas/ }))
  const prompt = screen.getByRole('heading', { level: 2, name: /[¿?]/ }).textContent
  await user.click(screen.getByRole('link', { name: 'Mi equipo' }))
  expect(await screen.findByText(/Todavía no capturaste ningún Pokémon/)).toBeVisible()
  await user.click(screen.getByRole('link', { name: 'Aventura' }))
  expect(await screen.findByRole('heading', { name: prompt! })).toBeVisible()
  expect(screen.getByLabelText('0 Pokémon capturados')).toBeVisible()
})

it('abre y recupera una forma específica directamente desde su ficha', () => {
  const entry: CompletedPokemon = {
    identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu', 'pikachu-rock-star'],
    region: 'Kanto', pokemon,
  }
  saveProgress([
    entry,
    {
      ...entry, identifier: 'pikachu-rock-star',
      pokemon: { ...pokemon, resourceId: 10080, formName: 'Estrella Rock', description: 'Una forma especial.' },
    },
  ])
  window.history.replaceState(null, '', '/#/equipo/pikachu-rock-star')
  const { unmount } = render(<App />)
  expect(screen.getByRole('heading', { name: 'Pikachu.' })).toBeVisible()
  expect(screen.getByText('#025 · Estrella Rock')).toBeVisible()
  expect(screen.getByText('Una forma especial.')).toBeVisible()
  expect(screen.getByRole('img', { name: 'Pokémon Pikachu' })).toBeVisible()
  unmount()
  render(<App />)
  expect(screen.getByText('Una forma especial.')).toBeVisible()
  expect(screen.getByRole('link', { name: '← Volver a mi equipo' })).toHaveAttribute('href', '#/equipo')
})

it('informa si la ficha solicitada no pertenece al equipo', async () => {
  window.history.replaceState(null, '', '/#/equipo/no-capturado')
  const user = userEvent.setup()
  render(<App />)
  expect(screen.getByRole('heading', { name: 'Ficha no disponible' })).toBeVisible()
  expect(screen.getByText('No encontramos este Pokémon en tu equipo.')).toBeVisible()
  await user.click(screen.getByRole('link', { name: '← Volver a mi equipo' }))
  expect(await screen.findByText(/Todavía no capturaste ningún Pokémon/)).toBeVisible()
})

it('muestra las formas no capturadas por región sin enlaces ni acceso a sus fichas', async () => {
  saveProgress([{ identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu', 'pikachu-rock-star'], region: 'Kanto', pokemon }])
  window.history.replaceState(null, '', '/#/equipo')
  render(<App />)
  const kanto = await screen.findByRole('region', { name: 'Región Kanto' })
  expect(await within(kanto).findByText('Estrella Rock')).toBeVisible()
  expect(within(kanto).getByRole('link', { name: /Pikachu.*Ver ficha/ })).toHaveAttribute('href', '#/equipo/pikachu')
  const missing = within(kanto).getByText('Estrella Rock').closest('.collection-entry')!
  expect(within(missing as HTMLElement).getByText('Sin capturar')).toBeVisible()
  expect(missing.tagName).toBe('DIV')
  expect(within(missing as HTMLElement).queryByRole('link')).not.toBeInTheDocument()
  expect(within(await screen.findByRole('region', { name: 'Región Johto' })).getByText('Chikorita')).toBeVisible()
  act(() => { window.location.hash = '#/equipo/pikachu-rock-star'; window.dispatchEvent(new HashChangeEvent('hashchange')) })
  expect(screen.getByRole('heading', { name: 'Ficha no disponible' })).toBeVisible()
})

it('conserva las capturas si falla el catálogo y permite reintentarlo', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(loadCatalog).mockRejectedValueOnce(new Error('Sin conexión'))
  saveProgress([{ identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu'], region: 'Kanto', pokemon }])
  window.history.replaceState(null, '', '/#/equipo')
  const user = userEvent.setup()
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Tus capturas guardadas siguen disponibles')
  expect(screen.getByRole('link', { name: /Pikachu.*Ver ficha/ })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Reintentar catálogo' }))
  expect(await screen.findByText('Chikorita')).toBeVisible()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('permite ver las fichas guardadas sin conexión y avisa si falla la imagen', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  findNext.mockRejectedValueOnce(new Error('Sin conexión'))
  saveProgress([{ identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu'], region: 'Kanto', pokemon }])
  window.history.replaceState(null, '', '/#/equipo')
  const user = userEvent.setup()
  render(<App />)
  const image = screen.getByRole('img', { name: 'Pokémon Pikachu' })
  fireEvent.error(image)
  expect(screen.getByText('Imagen no disponible')).toBeVisible()
  await user.click(screen.getByText('Pikachu', { selector: '.collection-name' }))
  expect(await screen.findByText(pokemon.description!)).toBeVisible()
})

it('no marca como completado si no puede guardarlo y permite reintentar', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const user = userEvent.setup()
  render(<App />)
  await user.type(await screen.findByRole('textbox'), 'Pikachu')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  await user.click(screen.getByRole('button', { name: /Vamos a las preguntas/ }))
  for (let index = 0; index < 3; index++) {
    await user.click(screen.getByRole('button', { name: currentAnswer() }))
    await user.click(screen.getByRole('button', { name: /Siguiente pregunta/ }))
  }
  const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Sin espacio') })
  await user.click(screen.getByRole('button', { name: currentAnswer() }))
  expect(screen.getByRole('alert')).toHaveTextContent('No pudimos guardar tu progreso')
  expect(screen.getByLabelText('0 Pokémon capturados')).toBeVisible()
  expect(screen.queryByRole('heading', { name: '¡Capturaste a Pikachu!' })).not.toBeInTheDocument()
  setItem.mockRestore()
  await user.click(screen.getByRole('button', { name: /Reintentar captura/ }))
  expect(screen.getByLabelText('1 Pokémon capturado')).toBeVisible()
})

it('informa si el progreso está dañado y permite borrarlo con confirmación', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.setItem('pokelearn-progress-v1', '{')
  const user = userEvent.setup()
  render(<App />)
  expect(screen.getByRole('alert')).toHaveTextContent('No pudimos leer tu progreso')
  expect(screen.getByLabelText('Progreso no disponible')).toBeVisible()
  expect(localStorage.getItem('pokelearn-progress-v1')).toBe('{')
  await user.click(screen.getByRole('link', { name: 'Ir a mi equipo para reiniciar' }))
  await screen.findByRole('heading', { name: 'Pokémon capturados' })
  await user.click(screen.getByRole('button', { name: 'Reiniciar progreso' }))
  await user.click(screen.getByRole('button', { name: 'Sí, borrar y reiniciar' }))
  await user.click(screen.getByRole('link', { name: '← Volver a la aventura' }))
  expect(await screen.findByRole('textbox')).toBeVisible()
  expect(screen.getByLabelText('0 Pokémon capturados')).toBeVisible()
})

it('identifica las formas especiales y explica si su imagen representa la forma habitual', async () => {
  vi.mocked(loadPokemon).mockResolvedValue({
    ...pokemon, resourceId: 10266, id: 1007, name: 'Koraidon',
    formName: 'Forma acuática', imageIsRepresentative: true,
  })
  const user = userEvent.setup()
  render(<App />)
  await screen.findByRole('textbox')
  expect(screen.getByText('Forma acuática')).toBeVisible()
  expect(screen.getByText('Imagen de la forma habitual')).toBeVisible()
  expect(screen.getByText('#1007')).toBeVisible()
  await user.type(screen.getByRole('textbox'), 'Koraidon')
  await user.click(screen.getByRole('button', { name: /Comprobar nombre/ }))
  expect(screen.getByText(/La descripción, el color, la categoría, el hábitat y la generación corresponden a la especie/)).toBeVisible()
})

it('informa cuando falla la imagen sin bloquear la práctica de escritura', async () => {
  render(<App />)
  const image = await screen.findByRole('img', { name: 'Pokémon Pikachu' })
  fireEvent.error(image)
  expect(screen.getByText(/No pudimos cargar la imagen de Pikachu/)).toBeVisible()
  expect(screen.getByRole('textbox')).toBeEnabled()
})

it('cancela una carga pendiente al desmontar la aplicación', async () => {
  vi.mocked(loadPokemon).mockImplementation(() => new Promise(() => {}))
  const { unmount } = render(<App />)
  await waitFor(() => expect(loadPokemon).toHaveBeenCalledOnce())
  const signal = vi.mocked(loadPokemon).mock.calls[0]![1]
  unmount()
  expect(signal.aborted).toBe(true)
})

it('interrumpe una carga que supera 15 segundos y ofrece reintentar', async () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(loadPokemon).mockImplementation((_id, signal) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Timeout', 'AbortError')))
  }))
  try {
    render(<App />)
    await act(async () => { await vi.advanceTimersByTimeAsync(15000) })
    expect(screen.getByRole('alert')).toHaveTextContent('La carga tardó demasiado')
    expect(screen.getByRole('button', { name: /Volver a intentar/ })).toBeEnabled()
  } finally {
    vi.useRealTimers()
  }
})
