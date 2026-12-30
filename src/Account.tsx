import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { Game } from './App'
import { CloudProgress } from './cloud-progress'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const client = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

function AccountGame({ client, session, signOut }: {
  client: SupabaseClient
  session: Session
  signOut: () => Promise<boolean>
}) {
  const store = useMemo(() => new CloudProgress({
    async read() {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 15000)
      try {
        const { data, error } = await client.rpc('pokelearn_read_state', { expected_user_id: session.user.id }).abortSignal(controller.signal).single()
        if (error) throw error
        return data
      } finally { clearTimeout(timeout) }
    },
    async write(revision, completed, reset, extras) {
      const controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 15000)
      try {
        const { data, error } = await client.rpc('pokelearn_write_state', {
          expected_user_id: session.user.id, expected_revision: revision, new_completed: completed,
          new_extras: extras, is_reset: reset,
        }).abortSignal(controller.signal).maybeSingle()
        if (error) throw error
        return data
      } finally { clearTimeout(timeout) }
    },
  }, session.user.id), [client, session.user.id])
  const [ready, setReady] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('')
  const [, refresh] = useState(0)
  const [confirmSignOut, setConfirmSignOut] = useState(false)

  useEffect(() => {
    let active = true
    const unsubscribe = store.subscribe(() => { if (active) refresh((value) => value + 1) })
    store.initialize().then(() => {
      if (active) { setReady(true); setMessage('') }
    }).catch((error: unknown) => {
      console.error('No se pudo abrir el progreso:', error)
      if (active) setMessage('No pudimos abrir tu progreso. Revisá la conexión y el almacenamiento del navegador, y volvé a intentar.')
    })
    const online = () => { void store.sync() }
    const focus = () => { void store.sync() }
    const storage = (event: StorageEvent) => {
      if (!store.isStorageKey(event.key)) return
      try { store.storageChanged() }
      catch (error) {
        console.error('No se pudo leer el progreso actualizado:', error)
        setMessage('No pudimos leer el progreso actualizado de este navegador.')
      }
    }
    window.addEventListener('online', online)
    window.addEventListener('focus', focus)
    window.addEventListener('storage', storage)
    return () => {
      active = false
      unsubscribe()
      window.removeEventListener('online', online)
      window.removeEventListener('focus', focus)
      window.removeEventListener('storage', storage)
    }
  }, [store, attempt])

  useEffect(() => () => store.stop(), [store])

  function decideLegacy(importEntries: boolean) {
    try { store.decideLegacy(importEntries); refresh((value) => value + 1) }
    catch (error) {
      console.error('No se pudo procesar el progreso anterior:', error)
      setMessage('No pudimos leer o guardar el progreso anterior. Revisá el almacenamiento del navegador.')
    }
  }

  function resolveConflict(keepLocal: boolean) {
    try { store.resolveConflict(keepLocal) }
    catch (error) {
      console.error('No se pudo resolver el conflicto:', error)
      setMessage('No pudimos guardar tu decisión. Revisá el almacenamiento del navegador.')
    }
  }

  const exit = async () => {
    if (!await signOut()) {
      setMessage('No se pudo cerrar completamente la sesión. Volvé a intentar.')
    }
  }

  if (!ready) return <div className="app-shell"><section className="status-panel">
    <h1>Tu aventura te espera</h1>
    {message ? <><p role="alert">{message}</p><button className="primary-button" onClick={() => setAttempt((value) => value + 1)}>Volver a intentar</button></>
      : <p role="status">Abriendo tu progreso...</p>}
    <button className="secondary-button" onClick={() => void exit()}>Cerrar sesión</button>
  </section></div>

  let legacyCount: number
  try { legacyCount = store.legacy().length }
  catch (error) {
    console.error('No se pudo leer el progreso anterior:', error)
    return <div className="app-shell"><section className="status-panel" role="alert">
      <h1>No pudimos leer el progreso anterior</h1>
      <p>Los datos anteriores no se modificaron. Revisá el almacenamiento de este navegador.</p>
      {message && <p>{message}</p>}
      <button className="primary-button" onClick={() => decideLegacy(false)}>Continuar sin importar</button>
      <button className="secondary-button" onClick={() => void exit()}>Cerrar sesión</button>
    </section></div>
  }

  if (legacyCount) return <div className="app-shell"><section className="status-panel">
    <h1>Encontramos capturas anteriores</h1>
    <p>Hay {legacyCount} capturas en este navegador. ¿Querés incorporarlas a esta cuenta? Se conservarán también en el navegador.</p>
    {message && <p role="alert">{message}</p>}
    <button className="primary-button" onClick={() => decideLegacy(true)}>Incorporar capturas</button>
    <button className="secondary-button" onClick={() => decideLegacy(false)}>No incorporarlas</button>
    <button className="secondary-button" onClick={() => void exit()}>Cerrar sesión</button>
  </section></div>

  if (store.status === 'conflict') return <div className="app-shell"><section className="status-panel">
    <h1>Hay cambios en otro dispositivo</h1>
    <p>El progreso cambió o se reinició mientras este dispositivo tenía cambios pendientes. Elegí si querés aplicar tus cambios locales sobre el progreso actual de la cuenta o descartarlos.</p>
    {store.hasPendingReset() && <p>Entre tus cambios hay un reinicio: si los aplicás, se borrarán las capturas actuales de la cuenta y se conservarán las que hiciste después de ese reinicio.</p>}
    {message && <p role="alert">{message}</p>}
    <button className="primary-button" onClick={() => resolveConflict(true)}>Aplicar mis cambios locales</button>
    <button className="secondary-button" onClick={() => resolveConflict(false)}>Descartar mis cambios locales</button>
    <button className="secondary-button" onClick={() => void exit()}>Cerrar sesión</button>
  </section></div>

  return <>
    <div className="account-bar">
      <span>{session.user.email ?? 'Sesión iniciada'}</span>
      {message && <span role="alert">{message}</span>}
      <span role={store.status === 'offline' ? 'alert' : 'status'}>
        {store.status === 'synced' ? 'Progreso sincronizado' : store.status === 'syncing' ? 'Sincronizando...' : store.error || 'Sin conexión: cambios guardados en este navegador.'}
      </span>
      {store.status === 'offline' && <button className="secondary-button" onClick={() => void store.sync()}>Reintentar sincronización</button>}
      {!confirmSignOut ? <button className="secondary-button" onClick={() => setConfirmSignOut(true)}>Cerrar sesión</button>
        : <span>Los cambios pendientes quedan en este navegador.
          <button className="secondary-button" onClick={() => void exit()}>Confirmar salida</button>
          <button className="secondary-button" onClick={() => setConfirmSignOut(false)}>Cancelar</button>
        </span>}
    </div>
    <Game store={store} />
  </>
}

export default function Account() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!client) return
    let active = true
    let receivedAuthEvent = false
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => {
      if (active) { receivedAuthEvent = true; setSession(next) }
    })
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) { console.error('No se pudo recuperar la sesión:', error); setError('No pudimos recuperar tu sesión.') }
      if (!receivedAuthEvent) setSession(data.session)
    }).catch((error: unknown) => {
      console.error('No se pudo recuperar la sesión:', error)
      if (active) { setError('No pudimos recuperar tu sesión. Revisá tu conexión.'); if (!receivedAuthEvent) setSession(null) }
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  async function signIn() {
    if (!client) return
    setError('')
    try {
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: new URL(import.meta.env.BASE_URL, window.location.href).href },
      })
      if (error) throw error
    } catch (error) {
      console.error('No se pudo iniciar sesión:', error)
      setError('No pudimos iniciar sesión con Google. Volvé a intentar.')
    }
  }

  async function signOut() {
    if (!client) return false
    try {
      const { error } = await client.auth.signOut({ scope: 'local' })
      if (error) throw error
      return true
    } catch (error) {
      console.error('No se pudo cerrar completamente la sesión:', error)
      setError('No se pudo confirmar el cierre de sesión en el servidor.')
      return false
    }
  }

  if (!client) return <div className="app-shell"><section className="status-panel" role="alert">
    <h1>Falta configurar la cuenta</h1>
    <p>Configurá Supabase antes de iniciar la aplicación. Consultá las instrucciones del proyecto.</p>
  </section></div>
  if (session === undefined) return <div className="app-shell"><section className="status-panel" role="status"><h1>Preparando tu aventura...</h1></section></div>
  if (!session) return <div className="app-shell"><section className="status-panel">
    <h1>Bienvenidos a PokéLearn</h1>
    <p>Ingresá con una cuenta de Google para guardar tu progreso y continuar en otros dispositivos.</p>
    {error && <p role="alert">{error}</p>}
    <button className="primary-button" onClick={() => void signIn()}>Ingresar con Google</button>
  </section></div>
  return <AccountGame key={session.user.id} client={client} session={session} signOut={signOut} />
}
