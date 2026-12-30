import { useState } from 'react'
import type { ReactNode } from 'react'
import { celebrate, Confetti } from './celebration'
import { createQuestions } from './pokemon'
import type { Pokemon, Question } from './pokemon'
import { PokemonImage } from './pokemon-image'
import type { CompletedPokemon } from './progress'

const REQUIRED = 3
const QUESTIONS = 5

export const GYMS = [
  { id: 1, badge: 'Roca', leader: 'Brock', type: 'roca' },
  { id: 2, badge: 'Cascada', leader: 'Misty', type: 'agua' },
  { id: 3, badge: 'Trueno', leader: 'Teniente Surge', type: 'eléctrico' },
  { id: 4, badge: 'Arcoíris', leader: 'Erika', type: 'planta' },
  { id: 5, badge: 'Alma', leader: 'Koga', type: 'veneno' },
  { id: 6, badge: 'Pantano', leader: 'Sabrina', type: 'psíquico' },
  { id: 7, badge: 'Volcán', leader: 'Blaine', type: 'fuego' },
  { id: 8, badge: 'Tierra', leader: 'Giovanni', type: 'tierra' },
]
export type Gym = typeof GYMS[number]

function teamFor(gym: Gym, completed: CompletedPokemon[]) {
  return completed.filter((entry) => entry.pokemon.types.includes(gym.type))
}

/** Gimnasios que se acaban de abrir al capturar este Pokémon. */
export function openedGyms(completed: CompletedPokemon[], pokemon: Pokemon): Gym[] {
  return GYMS.filter((gym) => pokemon.types.includes(gym.type) && teamFor(gym, completed).length === REQUIRED)
}

// Las medallas ganadas se guardan por cuenta, solo en este dispositivo.
export function useBadges(userId = 'local') {
  const key = `pokelearn-badges:${userId}`
  const [badges, setBadges] = useState<number[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
      return Array.isArray(saved) ? saved.filter((id): id is number => typeof id === 'number') : []
    } catch (error) {
      console.warn('No se pudieron leer las medallas:', error)
      return []
    }
  })

  function save(next: number[]) {
    setBadges(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch (error) {
      console.warn('No se pudieron guardar las medallas:', error)
    }
  }

  return {
    badges,
    win: (id: number) => { if (!badges.includes(id)) save([...badges, id]) },
    reset: () => save([]),
  }
}

function BadgeImage({ gym }: { gym: Gym }) {
  return <PokemonImage src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/badges/${gym.id}.png`}
    className="badge-image" alt={`Medalla ${gym.badge}`} fallbackText="🏅" fallbackClassName="badge-image" />
}

export function BadgeCase({ completed, badges }: { completed: CompletedPokemon[]; badges: number[] }) {
  return <section className="collection" aria-labelledby="badges-title">
    <span className="eyebrow">RETÁ A LOS LÍDERES</span>
    <h2 id="badges-title">Medallas de gimnasio</h2>
    <p>Capturá {REQUIRED} Pokémon del tipo que pide cada gimnasio y superá su desafío.</p>
    <ul className="medal-list">
      {GYMS.map((gym) => {
        const count = teamFor(gym, completed).length
        const open = count >= REQUIRED
        const won = open && badges.includes(gym.id)
        return <li key={gym.id} className={won ? 'medal' : 'medal medal-locked'}>
          <BadgeImage gym={gym} />
          <strong>{gym.badge}</strong>
          <span>{gym.leader} · tipo {gym.type}</span>
          {open
            ? <a className="gym-link" href={`#/gimnasio/${gym.id}`}>{won ? '✓ Ganada' : `¡Desafiar a ${gym.leader}!`}</a>
            : <span>{count} de {REQUIRED}</span>}
        </li>
      })}
    </ul>
  </section>
}

type GymQuestion = Question & { entry: CompletedPokemon; asksName: boolean }

function shuffle<T>(items: T[]): T[] {
  return items.map((item) => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ item }) => item)
}

function gymQuestions(team: CompletedPokemon[], completed: CompletedPokemon[]): GymQuestion[] {
  const members = shuffle(team)
  const names = [...new Set(completed.map((entry) => entry.pokemon.name))]
  return Array.from({ length: QUESTIONS }, (_, index) => {
    const entry = members[index % members.length]!
    const { name } = entry.pokemon
    if (index % 2 === 1) return { ...createQuestions(entry.pokemon)[0]!, entry, asksName: false }
    const others = shuffle(names.filter((other) => other !== name))
    for (const extra of ['Pikachu', 'Eevee', 'Snorlax']) {
      if (others.length < 2 && extra !== name && !others.includes(extra)) others.push(extra)
    }
    return {
      entry, asksName: true, prompt: '¿Cómo se llama este Pokémon?', answer: name,
      options: shuffle([name, ...others.slice(0, 2)]), hint: `Empieza con ${Array.from(name)[0]}.`,
    }
  })
}

function Challenge({ gym, team, completed, onWin, renderFacts }: {
  gym: Gym
  team: CompletedPokemon[]
  completed: CompletedPokemon[]
  onWin: () => void
  renderFacts: (pokemon: Pokemon) => ReactNode
}) {
  const [questions, setQuestions] = useState(() => gymQuestions(team, completed))
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [won, setWon] = useState(false)
  const question = questions[index]!
  const answered = selected === question.answer
  const { pokemon } = question.entry

  function answer(option: string) {
    setSelected(option)
    if (option === question.answer && index + 1 === questions.length) {
      celebrate(pokemon.resourceId, pokemon.id)
      onWin()
      setWon(true)
    }
  }

  if (won) return <div className="gym-card">
    <Confetti />
    <BadgeImage gym={gym} />
    <h2>¡Ganaste la medalla {gym.badge}!</h2>
    <p>{gym.leader} te felicita. Leíste y respondiste muy bien.</p>
    <a className="team-link" href="#/capturas">Ver mis medallas →</a>
    <button type="button" className="mode-toggle" onClick={() => {
      setQuestions(gymQuestions(team, completed))
      setIndex(0)
      setSelected(null)
      setWon(false)
    }}>Jugar de nuevo</button>
  </div>

  return <div className="gym-card">
    <span className="eyebrow">PREGUNTA {index + 1} DE {questions.length}</span>
    <PokemonImage key={question.entry.identifier} src={pokemon.image} className="pokemon-image"
      alt={question.asksName ? 'Pokémon del desafío' : `Pokémon ${pokemon.name}`}
      fallbackText="No pudimos cargar la imagen." fallbackClassName="image-error" />
    <h2>{question.prompt}</h2>
    <div className="answers" role="group" aria-label="Opciones de respuesta">
      {question.options.map((option) => <button key={option} type="button" disabled={answered}
        className={`answer-button ${selected === option ? answered ? 'correct' : 'incorrect' : ''}`}
        onClick={() => answer(option)}>
        {option}<span aria-hidden="true">{selected === option ? answered ? '✓' : '↻' : '○'}</span>
      </button>)}
    </div>
    <p className="feedback" role="status">{selected === null ? '' : answered ? '¡Muy bien!' : `¡Probemos otra vez! ${question.hint}`}</p>
    {answered && <button type="button" className="primary-button" onClick={() => { setIndex(index + 1); setSelected(null) }}>
      Siguiente pregunta <span aria-hidden="true">→</span>
    </button>}
    {!question.asksName && <details key={index} className="review-facts"><summary>Leer su ficha</summary>{renderFacts(pokemon)}</details>}
  </div>
}

export function GymPage({ gym, completed, onWin, renderFacts }: {
  gym: Gym
  completed: CompletedPokemon[]
  onWin: () => void
  renderFacts: (pokemon: Pokemon) => ReactNode
}) {
  const team = teamFor(gym, completed)
  if (team.length < REQUIRED) {
    return <div className="gym-card">
      <BadgeImage gym={gym} />
      <p>Todavía no podés desafiar a {gym.leader}. Tenés {team.length} de {REQUIRED} Pokémon de tipo {gym.type}.</p>
      <a className="team-link" href="#/">Ir a capturar →</a>
    </div>
  }
  return <Challenge gym={gym} team={team} completed={completed} onWin={onWin} renderFacts={renderFacts} />
}
