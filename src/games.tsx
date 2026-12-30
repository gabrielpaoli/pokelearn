import { useState } from 'react'
import type { ReactNode } from 'react'
import { celebrate, Confetti } from './celebration'
import { colorNames, createQuestions, formatWeight, shuffle, typeNames } from './pokemon'
import type { Pokemon } from './pokemon'
import { PokemonImage } from './pokemon-image'
import type { CompletedPokemon } from './progress'
import { SpeakGame } from './speak'
import { TraceGame } from './trace'

const ROUNDS = 5
const RIVALS = [
  { id: 130, name: 'Gyarados' }, { id: 143, name: 'Snorlax' },
  { id: 149, name: 'Dragonite' }, { id: 150, name: 'Mewtwo' },
]

export const GAMES = [
  { id: 'memotest', icon: '🃏', title: 'Memotest', description: 'Uní cada nombre con su imagen.', required: 3 },
  { id: 'frases', icon: '✏️', title: 'Completá la frase', description: 'Elegí la palabra que falta.', required: 1 },
  { id: 'ordenar', icon: '🧩', title: 'Ordená la oración', description: 'Tocá las palabras en orden.', required: 1 },
  { id: 'trazar', icon: '🖍️', title: 'Trazá las letras', description: 'Dibujá las letras con el dedo.', required: 1 },
  { id: 'leer', icon: '🎤', title: 'Leé en voz alta', description: 'Decí el nombre al micrófono.', required: 1 },
  { id: 'batalla', icon: '⚔️', title: 'Batalla de lectura', description: 'Cada respuesta correcta es un golpe.', required: 1 },
]
export type Game = typeof GAMES[number]

function pick<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]!
}

/** La última palabra de cada oración es la que se puede esconder. */
export function sentencesFor(pokemon: Pokemon): { words: string[]; options: string[] }[] {
  const { name } = pokemon
  const sentence = (start: string[], answer: string, alternatives: string[]) => ({
    words: [...start, answer],
    options: shuffle([answer, ...shuffle(alternatives.filter((other) => other !== answer)).slice(0, 2)]),
  })
  return [
    sentence([name, 'es', 'de', 'color'], pokemon.color, colorNames),
    sentence([name, 'es', 'de', 'tipo'], pokemon.types[0]!, typeNames.filter((type) => !pokemon.types.includes(type))),
    sentence([name, 'pesa'], formatWeight(pokemon.weight), [formatWeight(pokemon.weight + 1), formatWeight(pokemon.weight + 10)]),
    sentence([name, 'mide'], `${pokemon.height} cm`, [`${pokemon.height + 20} cm`, `${pokemon.height + 50} cm`]),
  ]
}

function newRounds(completed: CompletedPokemon[]) {
  const members = shuffle([...completed])
  return Array.from({ length: ROUNDS }, (_, index) => {
    const entry = members[index % members.length]!
    return { entry, ...pick(sentencesFor(entry.pokemon)) }
  })
}

function Picture({ entry, className = 'pokemon-image' }: { entry: CompletedPokemon; className?: string }) {
  return <PokemonImage key={entry.identifier} src={entry.pokemon.image} className={className}
    alt={`Pokémon ${entry.pokemon.name}`} fallbackText="No pudimos cargar la imagen." fallbackClassName="image-error" />
}

function Options({ options, answer, selected, onSelect }: {
  options: string[]; answer: string; selected: string | null; onSelect: (option: string) => void
}) {
  const answered = selected === answer
  return <>
    <div className="answers" role="group" aria-label="Opciones de respuesta">
      {options.map((option) => <button key={option} type="button" disabled={answered}
        className={`answer-button ${selected === option ? answered ? 'correct' : 'incorrect' : ''}`}
        onClick={() => onSelect(option)}>
        {option}<span aria-hidden="true">{selected === option ? answered ? '✓' : '↻' : '○'}</span>
      </button>)}
    </div>
    <p className="feedback" role="status">{selected === null ? '' : answered ? '¡Muy bien!' : '¡Casi! Leé otra vez y probá.'}</p>
  </>
}

function Finished({ title, onRestart, children }: { title: string; onRestart: () => void; children?: ReactNode }) {
  return <div className="gym-card">
    <Confetti />
    <h2>{title}</h2>
    {children}
    <button type="button" className="primary-button" onClick={onRestart}>Jugar de nuevo <span aria-hidden="true">↻</span></button>
    <a className="team-link" href="#/juegos">Elegir otro juego</a>
  </div>
}

function Memotest({ completed }: { completed: CompletedPokemon[] }) {
  const deal = () => {
    const unique = [...new Map(completed.map((entry) => [entry.pokemon.name, entry])).values()]
    return shuffle(shuffle(unique).slice(0, 6).flatMap((entry) => [{ entry, image: true }, { entry, image: false }]))
  }
  const [cards, setCards] = useState(deal)
  const [open, setOpen] = useState<number[]>([])
  const [matched, setMatched] = useState<string[]>([])

  function flip(index: number) {
    if (open.length < 2 && open.includes(index)) return
    const next = open.length === 2 ? [index] : [...open, index]
    const [first, second] = next.map((position) => cards[position]!)
    if (second && first!.entry.pokemon.name === second.entry.pokemon.name) {
      celebrate(second.entry.pokemon.id, second.entry.pokemon.id)
      setMatched([...matched, second.entry.pokemon.name])
      setOpen([])
    } else setOpen(next)
  }

  if (matched.length * 2 === cards.length) {
    return <Finished title="¡Encontraste todas las parejas!" onRestart={() => { setCards(deal()); setMatched([]); setOpen([]) }} />
  }
  return <div className="gym-card">
    {cards.length < 6 && <p>Capturá Pokémon distintos para tener más parejas.</p>}
    <div className="memo-grid">
      {cards.map(({ entry, image }, index) => {
        const done = matched.includes(entry.pokemon.name)
        const visible = done || open.includes(index)
        const label = `Carta ${index + 1}${visible ? `: ${image ? 'imagen de ' : 'nombre '}${entry.pokemon.name}` : ''}`
        return <button key={index} type="button" aria-label={label} disabled={done}
          className={`memo-card ${visible ? 'memo-open' : ''}`} onClick={() => flip(index)}>
          {!visible ? <span className="pokeball" aria-hidden="true" />
            : image ? <Picture entry={entry} className="memo-image" /> : entry.pokemon.name}
        </button>
      })}
    </div>
    <p role="status">{open.length === 2 ? 'No son pareja. Tocá otra carta.' : `Parejas: ${matched.length} de ${cards.length / 2}`}</p>
  </div>
}

function Sentences({ completed, ordering }: { completed: CompletedPokemon[]; ordering: boolean }) {
  const scramble = (words: string[]) => {
    const tiles = shuffle(words.map((_, index) => index))
    if (tiles.every((tile, index) => tile === index)) tiles.reverse()
    return tiles
  }
  const start = () => newRounds(completed).map((round) => ({ ...round, tiles: scramble(round.words) }))
  const [rounds, setRounds] = useState(start)
  const [index, setIndex] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const [chosen, setChosen] = useState<number[]>([])

  if (index === rounds.length) {
    return <Finished title="¡Leíste todas las oraciones!" onRestart={() => { setRounds(start()); setIndex(0) }} />
  }
  const { entry, words, options, tiles } = rounds[index]!
  const answer = words.at(-1)!
  const full = chosen.length === words.length
  const built = chosen.map((tile) => words[tile]).join(' ')
  const solved = ordering ? full && built === words.join(' ') : selected === answer

  return <div className="gym-card">
    <span className="eyebrow">ORACIÓN {index + 1} DE {rounds.length}</span>
    <Picture entry={entry} />
    {ordering ? <>
      <p className="sentence" role="status" aria-label="Tu oración">{built || '...'}</p>
      <div className="letter-tiles" role="group" aria-label="Palabras para ordenar">
        {tiles.map((tile) => <button key={tile} type="button" className="word-tile" disabled={chosen.includes(tile)}
          onClick={() => setChosen([...chosen, tile])}>{words[tile]}</button>)}
      </div>
      <p className="feedback" role="status">{solved ? '¡Muy bien!' : full ? '¡Casi! Probá en otro orden.' : ''}</p>
      {!solved && <button type="button" className="secondary-button" disabled={!chosen.length}
        onClick={() => setChosen([])}>Empezar de nuevo</button>}
    </> : <>
      <p className="sentence">{words.slice(0, -1).join(' ')} <span className="blank">{solved ? answer : '______'}</span></p>
      <Options options={options} answer={answer} selected={selected} onSelect={setSelected} />
    </>}
    {solved && <button type="button" className="primary-button"
      onClick={() => { setIndex(index + 1); setSelected(null); setChosen([]) }}>
      Seguir <span aria-hidden="true">→</span>
    </button>}
  </div>
}

function Battle({ completed, fighter, renderFacts }: {
  completed: CompletedPokemon[]; fighter: CompletedPokemon; renderFacts: (pokemon: Pokemon) => ReactNode
}) {
  const nextTurn = () => {
    const entry = pick(completed)
    return { entry, question: createQuestions(entry.pokemon)[0]! }
  }
  const [rival, setRival] = useState(() => pick(RIVALS))
  const [turn, setTurn] = useState(nextTurn)
  const [health, setHealth] = useState(ROUNDS)
  const [selected, setSelected] = useState<string | null>(null)
  const { question, entry } = turn

  if (health === 0) {
    return <Finished title={`¡${fighter.pokemon.name} ganó la batalla!`} onRestart={() => {
      setRival(pick(RIVALS))
      setTurn(nextTurn())
      setHealth(ROUNDS)
      setSelected(null)
    }}><Picture entry={fighter} /></Finished>
  }

  function answer(option: string) {
    setSelected(option)
    if (option !== question.answer) return
    if (health === 1) celebrate(fighter.pokemon.id, fighter.pokemon.id)
    setHealth(health - 1)
  }

  return <div className="gym-card">
    <div className="battle">
      <figure><Picture entry={fighter} className="battle-image" /><figcaption>{fighter.pokemon.name}</figcaption></figure>
      <strong aria-hidden="true">VS</strong>
      <figure>
        <PokemonImage key={`${rival.id}-${health}`} className="battle-image battle-rival" alt={`Rival ${rival.name}`}
          src={`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${rival.id}.png`}
          fallbackText={rival.name} fallbackClassName="image-error" />
        <figcaption>{rival.name}</figcaption>
        <meter min={0} max={ROUNDS} value={health} aria-label="Energía del rival" />
      </figure>
    </div>
    <h2>{question.prompt}</h2>
    <Options options={question.options} answer={question.answer} selected={selected} onSelect={answer} />
    {selected === question.answer && <button type="button" className="primary-button"
      onClick={() => { setTurn(nextTurn()); setSelected(null) }}>
      Siguiente golpe <span aria-hidden="true">→</span>
    </button>}
    <details key={question.prompt} className="review-facts"><summary>Leer la ficha de {entry.pokemon.name}</summary>{renderFacts(entry.pokemon)}</details>
  </div>
}

export function GameMenu({ completed }: { completed: CompletedPokemon[] }) {
  return <div className="game-menu">
    {GAMES.map((game) => completed.length >= game.required
      ? <a key={game.id} className="game-card" href={`#/juegos/${game.id}`}>
        <span aria-hidden="true">{game.icon}</span><strong>{game.title}</strong><p>{game.description}</p>
      </a>
      : <div key={game.id} className="game-card game-locked">
        <span aria-hidden="true">🔒</span><strong>{game.title}</strong>
        <p>Capturá {game.required} Pokémon para jugar.</p>
      </div>)}
  </div>
}

export function GamePlay({ game, completed, companionId, renderFacts }: {
  game: Game
  completed: CompletedPokemon[]
  companionId: string | null
  renderFacts: (pokemon: Pokemon) => ReactNode
}) {
  if (completed.length < game.required) {
    return <div className="gym-card">
      <p>Capturá {game.required} Pokémon para jugar.</p>
      <a className="team-link" href="#/">Ir a capturar →</a>
    </div>
  }
  switch (game.id) {
    case 'memotest': return <Memotest completed={completed} />
    case 'frases': return <Sentences completed={completed} ordering={false} />
    case 'ordenar': return <Sentences completed={completed} ordering />
    case 'trazar': return <TraceGame completed={completed} />
    case 'leer': return <SpeakGame completed={completed} />
    default: return <Battle completed={completed} renderFacts={renderFacts}
      fighter={completed.find((entry) => entry.identifier === companionId) ?? completed[0]!} />
  }
}
