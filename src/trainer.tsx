import { useState } from 'react'
import type { FormEvent } from 'react'
import { BadgeImage, GYMS } from './gym'
import type { CompletedPokemon } from './progress'
import { useExtras } from './extras'
import type { ExtrasStore } from './extras'
import { useCatalog } from './use-catalog'

const AVATARS = ['👧', '🧒', '👩‍🚀', '🦸‍♀️', '🧙‍♀️', '🐱']

export function ParentNote({ store }: { store: ExtrasStore }) {
  const [{ message }] = useExtras(store)
  return message.trim() ? <p className="parent-note">💌 {message}</p> : null
}

function ParentSection({ message, onChange }: { message: string; onChange: (message: string) => void }) {
  const [[a, b]] = useState(() => [6 + Math.floor(Math.random() * 4), 6 + Math.floor(Math.random() * 4)] as const)
  const [answer, setAnswer] = useState('')
  const [unlocked, setUnlocked] = useState(false)
  const [failed, setFailed] = useState(false)

  function unlock(event: FormEvent) {
    event.preventDefault()
    const right = Number(answer) === a * b
    setUnlocked(right)
    setFailed(!right)
  }

  return <section className="collection" aria-labelledby="parents-title">
    <span className="eyebrow">PARA PAPÁ Y MAMÁ</span>
    <h2 id="parents-title">Mensaje sorpresa</h2>
    <p>Aparece cuando gana una medalla. Se guarda en la cuenta.</p>
    {unlocked
      ? <>
        <label htmlFor="parent-message">Tu mensaje</label>
        <textarea id="parent-message" rows={3} maxLength={200} value={message}
          onChange={(event) => onChange(event.target.value)} placeholder="¡Muy bien, hija! Estoy orgulloso de vos." />
        <p role="status">{message.trim() ? 'Guardado.' : ''}</p>
      </>
      : <form className="parent-gate" onSubmit={unlock}>
        <label htmlFor="parent-answer">Para entrar: ¿cuánto es {a} × {b}?</label>
        <input id="parent-answer" inputMode="numeric" autoComplete="off" value={answer}
          onChange={(event) => setAnswer(event.target.value)} />
        <button className="secondary-button">Entrar</button>
        {failed && <p className="feedback" role="alert">No es correcto.</p>}
      </form>}
  </section>
}

function RegionMap({ completed }: { completed: CompletedPokemon[] }) {
  const { catalog, retry } = useCatalog()
  const captured = new Set(completed.map((entry) => entry.identifier))
  const regions = new Map<string, { total: number; captured: number }>()
  if (catalog.status === 'ready') {
    for (const pokemon of [...catalog.pokemon].sort((a, b) => a.generation - b.generation)) {
      const region = regions.get(pokemon.region) ?? { total: 0, captured: 0 }
      region.total++
      if (captured.has(pokemon.identifier)) region.captured++
      regions.set(pokemon.region, region)
    }
  }
  const current = Array.from(regions).find(([, region]) => region.captured < region.total)?.[0]

  return <section className="collection" aria-labelledby="map-title">
    <span className="eyebrow">TU VIAJE</span>
    <h2 id="map-title">Mapa de regiones</h2>
    {catalog.status === 'loading' && <p role="status">Dibujando el mapa...</p>}
    {catalog.status === 'error' && <div role="alert">
      <p>No pudimos cargar el mapa.</p>
      <button className="secondary-button" onClick={retry}>Reintentar mapa</button>
    </div>}
    <ol className="region-map">
      {Array.from(regions, ([name, region]) => {
        const done = region.captured === region.total
        return <li key={name} className={done ? 'map-done' : name === current ? 'map-current' : ''}>
          <strong>{done ? '🏆' : name === current ? '📍' : '○'} {name}</strong>
          <span>{region.captured} de {region.total}{name === current ? ' · Estás acá' : ''}</span>
          <meter min={0} max={region.total} value={region.captured} aria-label={`Avance en ${name}`} />
        </li>
      })}
    </ol>
  </section>
}

export function TrainerPage({ store, completed, badges }: {
  store: ExtrasStore
  completed: CompletedPokemon[]
  badges: number[]
}) {
  const [{ trainerName: name, avatar, message }, save] = useExtras(store)
  const won = GYMS.filter((gym) => badges.includes(gym.id))

  return <>
    <section className="collection trainer-card" aria-label="Carnet de entrenadora">
      <span className="trainer-avatar" aria-hidden="true">{avatar || AVATARS[0]}</span>
      <label htmlFor="trainer-name">Nombre de la entrenadora</label>
      <input id="trainer-name" maxLength={20} autoComplete="off" value={name}
        onChange={(event) => save({ trainerName: event.target.value })} placeholder="Tu nombre..." />
      <div className="avatar-list" role="group" aria-label="Elegí tu avatar">
        {AVATARS.map((option) => <button key={option} type="button" aria-pressed={option === (avatar || AVATARS[0])}
          onClick={() => save({ avatar: option })}>{option}</button>)}
      </div>
      <dl className="fact-grid">
        <div><dt>Capturas</dt><dd>{completed.length}</dd></div>
        <div><dt>Medallas de gimnasio</dt><dd>{won.length} de {GYMS.length}</dd></div>
      </dl>
      <div className="trainer-badges">{won.map((gym) => <BadgeImage key={gym.id} gym={gym} />)}</div>
    </section>
    <RegionMap completed={completed} />
    <ParentSection message={message} onChange={(next) => save({ message: next })} />
    <p className="input-help">Para instalar la app: abrí el menú del navegador y elegí «Agregar a la pantalla de inicio» (en iPhone, desde el botón Compartir de Safari).</p>
  </>
}
