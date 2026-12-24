import { waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CloudProgress } from './cloud-progress'
import { saveProgress } from './progress'
import type { CompletedPokemon } from './progress'

const pikachu: CompletedPokemon = {
  identifier: 'pikachu', species: 'pikachu', varieties: ['pikachu'], region: 'Kanto',
  pokemon: {
    resourceId: 25, id: 25, name: 'Pikachu', formName: null, image: null,
    imageIsRepresentative: false, color: 'amarillo', types: ['eléctrico'], height: 40,
    weight: 6, description: null, category: null, habitat: null, generation: 'I',
  },
}
const arbok: CompletedPokemon = {
  ...pikachu, identifier: 'arbok', species: 'arbok', varieties: ['arbok'],
  pokemon: { ...pikachu.pokemon, resourceId: 24, id: 24, name: 'Arbok' },
}

function createServer() {
  let online = true
  let current = { revision: 0, epoch: 'epoch-1', completed: [] as CompletedPokemon[] }
  const client = {
    async read() {
      if (!online) throw new Error('Sin conexión')
      return structuredClone(current)
    },
    async write(revision: number, completed: CompletedPokemon[], reset: boolean) {
      if (!online) throw new Error('Sin conexión')
      if (revision !== current.revision) return null
      current = {
        revision: current.revision + 1,
        epoch: reset ? `epoch-${current.revision + 2}` : current.epoch,
        completed: structuredClone(completed),
      }
      return structuredClone(current)
    },
  }
  return {
    client,
    offline: () => { online = false },
    online: () => { online = true },
    remote: () => structuredClone(current),
    change: (completed: CompletedPokemon[], reset: boolean) => {
      current = { revision: current.revision + 1, epoch: reset ? `epoch-${current.revision + 2}` : current.epoch, completed }
    },
  }
}

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => vi.restoreAllMocks())

it('sincroniza capturas pendientes sin conexión y conserva las de otro dispositivo', async () => {
  const server = createServer()
  const store = new CloudProgress(server.client, 'uno')
  await store.initialize()
  await waitFor(() => expect(store.status).toBe('synced'))
  server.offline()
  store.capture(pikachu)
  await waitFor(() => expect(store.status).toBe('offline'))
  expect(store.read()).toEqual([pikachu])
  store.stop()

  server.change([arbok], false)
  server.online()
  const reopened = new CloudProgress(server.client, 'uno')
  await reopened.initialize()
  await waitFor(() => expect(reopened.status).toBe('synced'))
  expect(server.remote().completed.map((entry) => entry.identifier)).toEqual(['arbok', 'pikachu'])
  reopened.stop()
})

it('solicita una decisión si otro dispositivo reinició mientras había capturas pendientes', async () => {
  const server = createServer()
  const store = new CloudProgress(server.client, 'uno')
  await store.initialize()
  await waitFor(() => expect(store.status).toBe('synced'))
  server.offline()
  store.capture(pikachu)
  await waitFor(() => expect(store.status).toBe('offline'))
  server.change([arbok], true)
  server.online()
  await store.sync()
  expect(store.status).toBe('conflict')
  expect(server.remote().completed).toEqual([arbok])
  store.resolveConflict(true)
  await waitFor(() => expect(store.status).toBe('synced'))
  expect(server.remote().completed.map((entry) => entry.identifier)).toEqual(['arbok', 'pikachu'])
  store.stop()
})

it('no sobrescribe cambios remotos cuando un reinicio local entra en conflicto', async () => {
  const server = createServer()
  const store = new CloudProgress(server.client, 'uno')
  await store.initialize()
  await waitFor(() => expect(store.status).toBe('synced'))
  server.offline()
  store.reset()
  await waitFor(() => expect(store.status).toBe('offline'))
  server.change([arbok], false)
  server.online()
  await store.sync()
  expect(store.status).toBe('conflict')
  store.resolveConflict(false)
  await waitFor(() => expect(store.status).toBe('synced'))
  expect(store.read()).toEqual([arbok])
  store.stop()
})

it('reintenta una escritura concurrente sin perder capturas de otro dispositivo', async () => {
  const server = createServer()
  const write = server.client.write
  let concurrent = true
  server.client.write = async (revision, completed, reset) => {
    if (concurrent) {
      concurrent = false
      server.change([arbok], false)
    }
    return write(revision, completed, reset)
  }
  const store = new CloudProgress(server.client, 'uno')
  await store.initialize()
  await waitFor(() => expect(store.status).toBe('synced'))
  store.capture(pikachu)
  await waitFor(() => expect(server.remote().completed).toHaveLength(2))
  expect(server.remote().completed.map((entry) => entry.identifier)).toEqual(['arbok', 'pikachu'])
  store.stop()
})

it('importa el progreso anterior solo si se acepta y mantiene las cuentas locales separadas', async () => {
  saveProgress([pikachu])
  const firstServer = createServer()
  const first = new CloudProgress(firstServer.client, 'uno')
  await first.initialize()
  await waitFor(() => expect(first.status).toBe('synced'))
  expect(first.legacy()).toEqual([pikachu])
  first.decideLegacy(true)
  await waitFor(() => expect(first.status).toBe('synced'))
  expect(firstServer.remote().completed).toEqual([pikachu])
  expect(first.legacy()).toEqual([])
  first.stop()
  const second = new CloudProgress(createServer().client, 'dos')
  await second.initialize()
  expect(second.read()).toEqual([])
  expect(second.legacy()).toEqual([pikachu])
  second.decideLegacy(false)
  expect(second.read()).toEqual([])
  expect(localStorage.getItem('pokelearn-progress-v1')).not.toBeNull()
  second.stop()
})
