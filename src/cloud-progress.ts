import { applyExtras, parseChange, parseExtras, readLocalExtras, resetExtras } from './extras'
import type { Extras, ExtrasChange } from './extras'
import { parseProgress, readProgress } from './progress'
import type { CompletedPokemon } from './progress'

interface Snapshot {
  revision: number
  epoch: string
  completed: CompletedPokemon[]
  extras: Extras
}
type Operation = { id: string; type: 'capture'; entry: CompletedPokemon } | { id: string; type: 'reset' }
  | { id: string; type: 'extras'; change: ExtrasChange }
interface Cache {
  base: Snapshot
  pending: Operation[]
  legacyHandled: boolean
  extrasImported?: boolean
}
export type SyncStatus = 'synced' | 'syncing' | 'offline' | 'conflict'
export interface ProgressRemote {
  read(): Promise<unknown>
  write(revision: number, completed: CompletedPokemon[], reset: boolean, extras: Extras): Promise<unknown | null>
}

function snapshot(value: unknown): Snapshot {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Progreso remoto inválido.')
  const record = value as Record<string, unknown>
  if (!Number.isSafeInteger(record.revision) || (record.revision as number) < 0 ||
      typeof record.epoch !== 'string' || !record.epoch) throw new Error('Progreso remoto inválido.')
  return {
    revision: record.revision as number,
    epoch: record.epoch,
    completed: parseProgress(JSON.stringify({ version: 1, completed: record.completed })),
    extras: parseExtras(record.extras),
  }
}

function parseCache(raw: string): Cache {
  const value: unknown = JSON.parse(raw)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('Progreso local inválido.')
  const record = value as Record<string, unknown>
  if (typeof record.legacyHandled !== 'boolean' || !Array.isArray(record.pending)) throw new Error('Progreso local inválido.')
  const pending: Operation[] = record.pending.map((item: unknown) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error('Cambio local inválido.')
    const operation = item as Record<string, unknown>
    if (typeof operation.id !== 'string' || !operation.id) throw new Error('Cambio local inválido.')
    if (operation.type === 'reset') return { id: operation.id, type: 'reset' }
    if (operation.type === 'extras') return { id: operation.id, type: 'extras', change: parseChange(operation.change) }
    if (operation.type === 'capture') {
      const entries = parseProgress(JSON.stringify({ version: 1, completed: [operation.entry] }))
      return { id: operation.id, type: 'capture', entry: entries[0]! }
    }
    throw new Error('Cambio local inválido.')
  })
  return {
    base: snapshot(record.base), pending, legacyHandled: record.legacyHandled,
    extrasImported: record.extrasImported === true,
  }
}

function applyOperations(base: Snapshot, pending: Operation[]): { completed: CompletedPokemon[]; extras: Extras } {
  const entries = new Map(base.completed.map((entry) => [entry.identifier, entry]))
  let extras = base.extras
  for (const operation of pending) {
    if (operation.type === 'reset') {
      entries.clear()
      extras = resetExtras(extras)
    } else if (operation.type === 'extras') extras = applyExtras(extras, operation.change)
    else entries.set(operation.entry.identifier, operation.entry)
  }
  return { completed: [...entries.values()], extras }
}

/** Lo que solo está en este dispositivo y la cuenta todavía no tiene. */
function missingExtras(local: Extras, account: Extras): ExtrasChange {
  const change: ExtrasChange = {}
  const badges = local.badges.filter((id) => !account.badges.includes(id))
  if (badges.length) change.badges = badges
  if (local.companion && !account.companion) change.companion = local.companion
  for (const field of ['trainerName', 'avatar', 'message'] as const) {
    if (local[field] && !account[field]) change[field] = local[field]
  }
  return change
}

export class CloudProgress {
  private readonly key: string
  private running = false
  private stopped = false
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private saveTimer: ReturnType<typeof setTimeout> | undefined
  private listeners = new Set<() => void>()
  status: SyncStatus = 'syncing'
  error = ''
  conflictRemote: Snapshot | null = null

  constructor(private remote: ProgressRemote, readonly userId: string) {
    this.key = `pokelearn-account-v1:${userId}`
  }

  private getCache(): Cache | null {
    const raw = localStorage.getItem(this.key)
    return raw === null ? null : parseCache(raw)
  }

  private putCache(cache: Cache) {
    localStorage.setItem(this.key, JSON.stringify(cache))
    this.emit()
  }

  private emit() { this.listeners.forEach((listener) => listener()) }
  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  isStorageKey(key: string | null): boolean { return key === this.key }

  storageChanged() {
    if (this.status === 'conflict' && this.conflictRemote) {
      const cache = this.getCache()
      if (cache && !cache.pending.length && cache.base.revision >= this.conflictRemote.revision) {
        this.conflictRemote = null
        this.status = 'offline'
      }
    }
    this.emit()
    void this.sync()
  }

  read(): CompletedPokemon[] {
    const cache = this.getCache()
    if (!cache) throw new Error('El progreso todavía no está disponible.')
    return applyOperations(cache.base, cache.pending).completed
  }

  readExtras(): Extras {
    const cache = this.getCache()
    if (!cache) throw new Error('El progreso todavía no está disponible.')
    return applyOperations(cache.base, cache.pending).extras
  }

  saveExtras(change: ExtrasChange) {
    const cache = this.getCache()
    if (!cache) throw new Error('El progreso todavía no está disponible.')
    const current = applyOperations(cache.base, cache.pending).extras
    if (JSON.stringify(applyExtras(current, change)) === JSON.stringify(current)) return
    cache.pending.push({ id: crypto.randomUUID(), type: 'extras', change })
    if (this.status === 'synced') this.status = 'syncing'
    this.putCache(cache)
    // Espera a que se termine de escribir antes de enviar.
    clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => { void this.sync() }, 800)
  }

  async initialize(): Promise<void> {
    this.stopped = false
    const cache = this.getCache()
    if (!cache) {
      const remote = await this.readRemote()
      if (this.stopped) return
      if (!this.getCache()) this.putCache({ base: remote, pending: [], legacyHandled: false })
    }
    this.status = 'offline'
    this.emit()
    void this.sync()
  }

  legacy(): CompletedPokemon[] {
    const cache = this.getCache()
    if (!cache || cache.legacyHandled) return []
    return readProgress()
  }

  hasPendingReset(): boolean {
    return this.getCache()?.pending.some((operation) => operation.type === 'reset') ?? false
  }

  decideLegacy(importEntries: boolean) {
    const cache = this.getCache()
    if (!cache) throw new Error('El progreso todavía no está disponible.')
    const entries = importEntries ? readProgress() : []
    const existing = new Set(applyOperations(cache.base, cache.pending).completed.map((entry) => entry.identifier))
    for (const entry of entries) {
      if (!existing.has(entry.identifier)) cache.pending.push({ id: crypto.randomUUID(), type: 'capture', entry })
    }
    cache.legacyHandled = true
    this.putCache(cache)
    void this.sync()
  }

  capture(entry: CompletedPokemon) {
    const cache = this.getCache()
    if (!cache) throw new Error('El progreso todavía no está disponible.')
    if (!applyOperations(cache.base, cache.pending).completed.some((item) => item.identifier === entry.identifier)) {
      cache.pending.push({ id: crypto.randomUUID(), type: 'capture', entry })
      this.putCache(cache)
      void this.sync()
    }
  }

  reset() {
    const cache = this.getCache()
    if (!cache) throw new Error('El progreso todavía no está disponible.')
    cache.pending.push({ id: crypto.randomUUID(), type: 'reset' })
    this.putCache(cache)
    void this.sync()
  }

  private async readRemote(): Promise<Snapshot> {
    return snapshot(await this.remote.read())
  }

  async sync(): Promise<void> {
    if (this.running || this.stopped || this.status === 'conflict') return
    this.running = true
    clearTimeout(this.retryTimer)
    this.status = 'syncing'
    this.error = ''
    this.emit()
    try {
      while (!this.stopped) {
        const remote = await this.readRemote()
        if (this.stopped) return
        const cache = this.getCache()
        if (!cache) throw new Error('No se encontró el progreso local.')
        if (remote.revision < cache.base.revision) throw new Error('La versión remota es anterior a la copia local.')
        if (cache.pending.length &&
            (remote.epoch !== cache.base.epoch ||
              (remote.revision !== cache.base.revision && cache.pending.some((op) => op.type === 'reset')))) {
          this.conflictRemote = remote
          this.status = 'conflict'
          this.emit()
          return
        }
        if (!cache.extrasImported) {
          // Si hubo un reinicio en otro dispositivo, lo guardado acá ya no vale.
          if (remote.epoch === cache.base.epoch) {
            const change = missingExtras(readLocalExtras(this.userId), applyOperations(remote, cache.pending).extras)
            if (Object.keys(change).length) cache.pending.push({ id: crypto.randomUUID(), type: 'extras', change })
          }
          cache.extrasImported = true
          this.putCache(cache)
        }
        if (!cache.pending.length) {
          this.putCache({ ...cache, base: remote })
          this.status = 'synced'
          this.emit()
          this.retryTimer = setTimeout(() => { void this.sync() }, 30000)
          return
        }
        const sent = cache.pending
        const next = applyOperations(remote, sent)
        const data = await this.remote.write(
          remote.revision, next.completed, sent.some((op) => op.type === 'reset'), next.extras,
        )
        if (this.stopped) return
        if (!data) continue
        const saved = snapshot(data)
        const latest = this.getCache()
        if (!latest) throw new Error('No se encontró el progreso local.')
        const sentIds = new Set(sent.map((op) => op.id))
        this.putCache({
          ...latest,
          base: latest.base.revision > saved.revision ? latest.base : saved,
          pending: latest.pending.filter((op) => !sentIds.has(op.id)),
        })
      }
    } catch (error) {
      if (this.stopped) return
      console.error('No se pudo sincronizar el progreso:', error)
      this.status = 'offline'
      this.error = 'No pudimos sincronizar. Tus cambios siguen guardados en este navegador; se reintentará automáticamente.'
      this.emit()
      this.retryTimer = setTimeout(() => { void this.sync() }, 15000)
    } finally {
      this.running = false
    }
  }

  resolveConflict(keepLocal: boolean) {
    const cache = this.getCache()
    if (!cache || !this.conflictRemote) throw new Error('No hay un conflicto para resolver.')
    this.putCache({ ...cache, base: this.conflictRemote, pending: keepLocal ? cache.pending : [] })
    this.conflictRemote = null
    this.status = 'offline'
    this.emit()
    void this.sync()
  }

  stop() {
    this.stopped = true
    clearTimeout(this.retryTimer)
    clearTimeout(this.saveTimer)
    this.listeners.clear()
  }
}
