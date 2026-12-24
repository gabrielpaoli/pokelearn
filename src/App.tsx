import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createQuestions, formatWeight, loadPokemon, normalizeAnswer } from './pokemon'
import type { Pokemon, Question } from './pokemon'
import { completedSpecies, createAdventureLoader } from './adventure'
import type { Selection } from './adventure'
import { loadCatalog } from './catalog'
import type { CatalogPokemon } from './catalog'
import { clearProgress, readProgress, saveProgress } from './progress'
import type { CompletedPokemon } from './progress'

type Stage = 'write' | 'learn' | 'quiz' | 'complete'
type RequestState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'finished' }
  | { status: 'ready'; pokemon: Pokemon; questions: Question[]; selection: Selection }

type ProgressState = { status: 'ready'; completed: CompletedPokemon[] } | { status: 'error' }

export interface ProgressStore {
  read(): CompletedPokemon[]
  capture(entry: CompletedPokemon): void
  reset(): void
  subscribe?(listener: () => void): () => void
}

const localStore: ProgressStore = {
  read: readProgress,
  capture(entry) {
    const entries = readProgress()
    if (!entries.some((item) => item.identifier === entry.identifier)) saveProgress([...entries, entry])
  },
  reset: clearProgress,
}

function initialProgress(store: ProgressStore): ProgressState {
  try {
    return { status: 'ready', completed: store.read() }
  } catch (error) {
    console.error('No se pudo leer el progreso:', error)
    return { status: 'error' }
  }
}

function PokemonPicture({ pokemon }: { pokemon: Pokemon }) {
  const [failed, setFailed] = useState(false)
  return failed || !pokemon.image
    ? <p className="image-error" role="status">No pudimos cargar la imagen de {pokemon.name}.</p>
    : <img className="pokemon-image" src={pokemon.image} alt={`Pokémon ${pokemon.name}`}
        onError={() => setFailed(true)} />
}

function PokemonFacts({ pokemon }: { pokemon: Pokemon }) {
  return (
    <div className="facts">
      <div className="fact-heading"><span className="eyebrow">SU FICHA</span><span>#{String(pokemon.id).padStart(3, '0')}</span></div>
      <h3>{pokemon.name}</h3>
      {pokemon.formName && <p className="color-note">La descripción, el color, la categoría, el hábitat y la generación corresponden a la especie.</p>}
      {pokemon.description
        ? <p className="description">{pokemon.description}</p>
        : <p className="description">No hay una descripción en español. ¡Podemos aprender con su ficha!</p>}
      <dl className="fact-grid">
        <div><dt>Color</dt><dd>{pokemon.color}</dd></div>
        <div><dt>Tipo</dt><dd>{pokemon.types.join(' y ')}</dd></div>
        <div><dt>Número</dt><dd>{pokemon.id}</dd></div>
        <div><dt>Altura</dt><dd>{pokemon.height} cm</dd></div>
        <div><dt>Peso</dt><dd>{formatWeight(pokemon.weight)}</dd></div>
        {pokemon.category && <div><dt>Categoría</dt><dd>{pokemon.category}</dd></div>}
        {pokemon.habitat && <div><dt>Hábitat</dt><dd>{pokemon.habitat}</dd></div>}
        <div><dt>Generación</dt><dd>{pokemon.generation}</dd></div>
      </dl>
      <p className="color-note">El color es el que indica la Pokédex; puede tener otros colores en su dibujo.</p>
    </div>
  )
}

function CollectionEntry({ entry }: { entry: CompletedPokemon }) {
  const [imageFailed, setImageFailed] = useState(false)
  return (
    <a className="collection-entry" href={`#/equipo/${encodeURIComponent(entry.identifier)}`}>
        <span className="collection-portrait">
          {entry.pokemon.image && !imageFailed
            ? <img className="collection-image" src={entry.pokemon.image} loading="lazy"
                alt={`Pokémon ${entry.pokemon.name}`} onError={() => setImageFailed(true)} />
            : <span className="collection-image-error">Imagen no disponible</span>}
        </span>
        <span className="collection-number">#{String(entry.pokemon.id).padStart(3, '0')}</span>
        <span className="collection-name">{entry.pokemon.name}</span>
        {entry.pokemon.formName && <span className="collection-form">{entry.pokemon.formName}</span>}
        {entry.pokemon.imageIsRepresentative && !imageFailed && <span className="collection-form">Imagen de la forma habitual</span>}
        <span className="collection-toggle">Ver ficha →</span>
    </a>
  )
}

function MissingCollectionEntry({ entry }: { entry: CatalogPokemon }) {
  const [imageFailed, setImageFailed] = useState(false)
  return (
    <div className="collection-entry collection-entry-missing">
      <span className="collection-portrait">
        {entry.image && !imageFailed
          ? <img className="collection-image" src={entry.image} loading="lazy"
              alt={`Pokémon ${entry.name}`} onError={() => setImageFailed(true)} />
          : <span className="collection-image-error">Imagen no disponible</span>}
      </span>
      <span className="collection-number">#{String(entry.id).padStart(3, '0')}</span>
      <span className="collection-name">{entry.name}</span>
      {entry.formName && <span className="collection-form">{entry.formName}</span>}
      <span className="collection-toggle">Sin capturar</span>
    </div>
  )
}

type CatalogState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; pokemon: CatalogPokemon[] }
type CollectionItem =
  | { identifier: string; captured: CompletedPokemon }
  | { identifier: string; missing: CatalogPokemon }

function CollectionCatalog({ completed }: { completed: CompletedPokemon[] }) {
  const [catalog, setCatalog] = useState<CatalogState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    let active = true
    setCatalog({ status: 'loading' })
    loadCatalog(controller.signal).then((pokemon) => {
      if (active) setCatalog({ status: 'ready', pokemon })
    }).catch((error: unknown) => {
      if (!active) return
      console.error('No se pudo cargar el catálogo:', error)
      setCatalog({ status: 'error' })
    }).finally(() => clearTimeout(timeout))
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt])

  const captured = new Map(completed.map((entry) => [entry.identifier, entry]))
  const regions = new Map<string, CollectionItem[]>()
  const included = new Set<string>()
  if (catalog.status === 'ready') {
    const ordered = [...catalog.pokemon].sort((a, b) => a.generation - b.generation || a.id - b.id)
    for (const pokemon of ordered) {
      const saved = captured.get(pokemon.identifier)
      const region = saved?.region ?? pokemon.region
      const entries = regions.get(region) ?? []
      entries.push(saved
        ? { identifier: pokemon.identifier, captured: saved }
        : { identifier: pokemon.identifier, missing: pokemon })
      regions.set(region, entries)
      included.add(pokemon.identifier)
    }
  }
  for (const entry of completed) {
    if (included.has(entry.identifier)) continue
    const entries = regions.get(entry.region) ?? []
    entries.push({ identifier: entry.identifier, captured: entry })
    regions.set(entry.region, entries)
  }

  return <>
    {completed.length === 0 && <p className="collection-empty">Todavía no capturaste ningún Pokémon. ¡Tu primer amigo te espera!</p>}
    {catalog.status === 'loading' && <p role="status">Cargando todos los Pokémon y sus formas...</p>}
    {catalog.status === 'error' && <div role="alert">
      <p>No pudimos cargar el catálogo completo. Tus capturas guardadas siguen disponibles.</p>
      <button className="secondary-button" onClick={() => setAttempt((value) => value + 1)}>Reintentar catálogo</button>
    </div>}
    {Array.from(regions, ([region, entries]) => <section key={region} className="collection-region" aria-label={`Región ${region}`}>
      <div className="region-heading"><h3>{region}</h3><span>{entries.filter((entry) => 'captured' in entry).length} capturados{catalog.status === 'ready' ? ` de ${entries.length}` : ''}</span></div>
      <div className="collection-list">{entries.map((entry) => 'captured' in entry
        ? <CollectionEntry key={entry.identifier} entry={entry.captured} />
        : <MissingCollectionEntry key={entry.identifier} entry={entry.missing} />,
      )}</div>
    </section>)}
  </>
}

export function Game({ store = localStore }: { store?: ProgressStore }) {
  const [hash, setHash] = useState(() => window.location.hash)
  const page = hash === '#/equipo' ? 'team' : hash.startsWith('#/equipo/') ? 'detail' : 'adventure'
  const [round, setRound] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState<RequestState>({ status: 'loading' })
  const [stage, setStage] = useState<Stage>('write')
  const [name, setName] = useState('')
  const [feedback, setFeedback] = useState('')
  const [questionIndex, setQuestionIndex] = useState(0)
  const [answered, setAnswered] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [progress, setProgress] = useState<ProgressState>(() => initialProgress(store))
  const [saveError, setSaveError] = useState('')
  const [resetError, setResetError] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const teamHeading = useRef<HTMLHeadingElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const loader = useRef(createAdventureLoader())
  const selectedPokemon = useRef<Selection | null>(null)

  useEffect(() => store.subscribe?.(() => setProgress(initialProgress(store))), [store])

  useEffect(() => {
    function updatePage() {
      setHash(window.location.hash)
    }

    window.addEventListener('hashchange', updatePage)
    return () => window.removeEventListener('hashchange', updatePage)
  }, [])

  useEffect(() => {
    if (progress.status !== 'ready') return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 15000)
    let active = true
    setRequest({ status: 'loading' })
    async function fetchPokemon() {
      let completed: CompletedPokemon[]
      try {
        completed = store.read()
      } catch (error) {
        if (active) {
          console.error('No se pudo leer el progreso:', error)
          setProgress({ status: 'error' })
        }
        return
      }
      if (active) setProgress({ status: 'ready', completed })
      if (selectedPokemon.current && completed.some((entry) => entry.identifier === selectedPokemon.current?.identifier)) {
        selectedPokemon.current = null
      }
      const selection = selectedPokemon.current ?? await loader.current(completed, controller.signal)
      if (!active) return
      if (!selection) {
        setRequest({ status: 'finished' })
        return
      }
      selectedPokemon.current = selection
      const pokemon = await loadPokemon(selection.identifier, controller.signal)
      if (active) setRequest({ status: 'ready', pokemon, selection, questions: createQuestions(pokemon) })
    }
    fetchPokemon().catch((error: unknown) => {
      if (!active) return
      console.error('No se pudo cargar el Pokémon:', error)
      setRequest({
        status: 'error',
        message: controller.signal.aborted
          ? 'La carga tardó demasiado. Probá de nuevo.'
          : 'No pudimos conectar con la PokéAPI. Revisá tu conexión y probá de nuevo.',
      })
    }).finally(() => clearTimeout(timeout))
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [round, attempt, progress.status, store])

  useEffect(() => {
    if (page !== 'adventure') teamHeading.current?.focus()
  }, [page, hash])

  useEffect(() => {
    if (page !== 'adventure' || request.status !== 'ready') return
    if (stage === 'write') input.current?.focus()
    else heading.current?.focus()
  }, [page, stage, questionIndex, request.status])

  useEffect(() => {
    if (progress.status === 'ready' && request.status === 'ready' && stage !== 'complete' &&
        progress.completed.some((entry) => entry.identifier === request.selection.identifier)) {
      nextPokemon()
    }
  }, [progress, request, stage])

  function checkName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.status !== 'ready') return
    if (normalizeAnswer(name) === normalizeAnswer(request.pokemon.name)) {
      setFeedback('')
      setStage('learn')
    } else {
      setFeedback('¡Casi! Mirá el nombre y probá otra vez. Podés hacerlo.')
      input.current?.focus()
    }
  }

  function checkAnswer(option: string, question: Question) {
    setSelected(option)
    if (option === question.answer) {
      setAnswered(true)
      setFeedback('¡Muy bien! Lo leíste y lo recordaste.')
      if (request.status === 'ready' && questionIndex + 1 === request.questions.length) {
        capturePokemon()
      }
    } else {
      setFeedback(`¡Probemos otra vez! ${question.hint}`)
    }
  }

  function capturePokemon() {
    if (request.status !== 'ready') return
    try {
      store.capture({
        identifier: request.selection.identifier,
        species: request.selection.species,
        varieties: request.selection.varieties,
        region: request.selection.region.name,
        pokemon: request.pokemon,
      })
      const completed = store.read()
      setProgress({ status: 'ready', completed })
      setSaveError('')
    } catch (error) {
      console.error('No se pudo guardar el progreso:', error)
      setSaveError('No pudimos guardar tu progreso. Revisá el almacenamiento del navegador y volvé a intentar.')
      return
    }
    setStage('complete')
    setFeedback('')
    setSelected(null)
    setAnswered(false)
  }

  function nextQuestion() {
    if (request.status !== 'ready' || !answered || questionIndex + 1 >= request.questions.length) return
    setQuestionIndex((index) => index + 1)
    setFeedback('')
    setSelected(null)
    setAnswered(false)
  }

  function nextPokemon() {
    setRequest({ status: 'loading' })
    setStage('write')
    setName('')
    setFeedback('')
    setQuestionIndex(0)
    setAnswered(false)
    setSelected(null)
    selectedPokemon.current = null
    setRound((value) => value + 1)
  }

  function resetProgress() {
    try {
      store.reset()
      selectedPokemon.current = null
      setProgress({ status: 'ready', completed: [] })
      setSaveError('')
      setResetError('')
      setConfirmReset(false)
      setStage('write')
      setName('')
      setFeedback('')
      setQuestionIndex(0)
      setAnswered(false)
      setSelected(null)
      setRound((value) => value + 1)
    } catch (error) {
      console.error('No se pudo reiniciar el progreso:', error)
      setResetError('No pudimos reiniciar el progreso. Revisá el almacenamiento del navegador y volvé a intentar.')
    }
  }

  const completed = progress.status === 'ready' ? progress.completed : []
  const detail = page === 'detail'
    ? completed.find((entry) => encodeURIComponent(entry.identifier) === hash.slice('#/equipo/'.length))
    : undefined
  const step = stage === 'write' ? 0 : stage === 'learn' ? 1 : 2
  const question = request.status === 'ready' ? request.questions[questionIndex] : undefined

  return (
    <div className="app-shell">
      <header className="header">
        <a className="brand" href="#/" aria-label="PokéLearn, inicio">
          <span className="pokeball" aria-hidden="true" />
          <span>poké<span className="brand-accent">learn</span><span className="brand-dot">.</span></span>
        </a>
        <nav className="site-nav" aria-label="Navegación principal">
          <a href="#/" aria-current={page === 'adventure' ? 'page' : undefined}>Aventura</a>
          <a href="#/equipo" className={page === 'detail' ? 'nav-parent' : undefined} aria-current={page === 'team' ? 'page' : undefined}>Mi equipo</a>
        </nav>
        <div className="score" aria-label={progress.status === 'ready' ? `${completed.length} Pokémon ${completed.length === 1 ? 'capturado' : 'capturados'}` : 'Progreso no disponible'}><span aria-hidden="true">★</span> {progress.status === 'ready' ? completed.length : '–'} <span className="score-label">{completed.length === 1 ? 'capturado' : 'capturados'}</span></div>
      </header>

      <main>
        {page === 'adventure' ? <>
        <div className="intro">
          <span className="eyebrow"><span className="green-dot" /> APRENDER ES UNA AVENTURA</span>
          <h1>Convertite en un verdadero<br /><span>Entrenador Pokémon.</span></h1>
          <p>Leé, escribí y descubrí el mundo Pokémon.<br />A tu ritmo, una palabra a la vez.</p>
        </div>

        <ol className="steps" aria-label="Pasos de la aventura">
          {['Escribí su nombre', 'Conocé al Pokémon', 'Respondé y aprendé'].map((label, index) => (
            <li key={label} className={index === step ? 'active' : index < step ? 'finished' : ''}
                aria-current={index === step ? 'step' : undefined}>
              <span className="step-number">{index < step ? '✓' : index + 1}</span><span>{label}</span>
            </li>
          ))}
        </ol>

        <section className="adventure-card" aria-label="Tu Pokémon y actividad">
          {progress.status === 'error' && <div className="status-panel" role="alert">
            <h2>No pudimos leer tu progreso</h2>
            <p>Revisá el almacenamiento del navegador. Podés volver a intentar o reiniciar el progreso guardado.</p>
            <button className="primary-button" onClick={() => setProgress(initialProgress(store))}>Volver a intentar <span aria-hidden="true">↻</span></button>
            <a className="team-link" href="#/equipo">Ir a mi equipo para reiniciar</a>
          </div>}
          {progress.status === 'ready' && <>
          {request.status === 'loading' && <div className="status-panel" role="status">
            <span className="pokeball loading-ball" aria-hidden="true" />
            <h2>Buscando un compañero...</h2><p>Una nueva aventura está por empezar.</p>
          </div>}
          {request.status === 'error' && <div className="status-panel" role="alert">
            <h2>Hagamos una pequeña pausa</h2><p>{request.message}</p>
            <button className="primary-button" onClick={() => setAttempt((value) => value + 1)}>Volver a intentar <span aria-hidden="true">↻</span></button>
          </div>}
          {request.status === 'finished' && <div className="status-panel">
            <h2>¡Completaste todas las regiones!</h2>
            <p>Capturaste todas las formas disponibles. Podés volver a verlas en tu equipo.</p>
            <a className="team-link" href="#/equipo">Ver mi equipo →</a>
          </div>}
          {request.status === 'ready' && <>
            <div className="pokemon-panel">
              <div className="pokemon-panel-top"><span className="eyebrow">TU COMPAÑERO DE AVENTURA</span><span className="number-badge">#{String(request.pokemon.id).padStart(3, '0')}</span></div>
              <div className="pokemon-stage">
                <span className="orbit orbit-one" aria-hidden="true" /><span className="orbit orbit-two" aria-hidden="true" />
                <span className="sparkle sparkle-one" aria-hidden="true">✦</span><span className="sparkle sparkle-two" aria-hidden="true">✧</span>
                <PokemonPicture key={request.pokemon.resourceId} pokemon={request.pokemon} />
              </div>
              <h2 className="pokemon-name">{request.pokemon.name}</h2>
              {request.pokemon.formName && <p className="pokemon-caption">{request.pokemon.formName}</p>}
              {request.pokemon.imageIsRepresentative && <p className="pokemon-caption">Imagen de la forma habitual</p>}
              <p className="pokemon-caption">{stage === 'write' ? '¡Hola! ¿Escribimos mi nombre?' : '¡Qué bueno aprender con vos!'}</p>
              <span className="region-tag">REGIÓN · {request.selection.region.name.toLocaleUpperCase('es')}</span>
            </div>
            <div className="activity-panel">
              {stage === 'write' && <>
                <span className="activity-icon" aria-hidden="true">✎</span>
                <p className="region-progress">{request.selection.region.name}: {request.selection.region.species.filter((species) => completedSpecies(species, completed)).length} de {request.selection.region.species.length} especies completas</p>
                <span className="eyebrow">PASO 1 · LETRA POR LETRA</span>
                <h2 ref={heading} tabIndex={-1}>¿Cómo me llamo?</h2>
                <p>Mirá el nombre de tu Pokémon y escribilo acá abajo. ¡No hay apuro!</p>
                <form onSubmit={checkName}>
                  <label htmlFor="pokemon-name">Escribí su nombre</label>
                  <input ref={input} id="pokemon-name" value={name} onChange={(event) => { setName(event.target.value); setFeedback('') }}
                    autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Tu respuesta..."
                    aria-describedby="writing-help name-feedback" />
                  <p id="writing-help" className="input-help">Mayúsculas o minúsculas, ¡las dos están bien! No hace falta copiar los signos especiales.</p>
                  <p id="name-feedback" className="feedback" role="status">{feedback}</p>
                  <button className="primary-button" disabled={!name.trim()}>Comprobar nombre <span aria-hidden="true">→</span></button>
                </form>
                <div className="tip"><span aria-hidden="true">✦</span><p><strong>Cada intento cuenta.</strong><br />Equivocarse también es parte de aprender.</p></div>
              </>}
              {stage === 'learn' && <>
                <span className="eyebrow">PASO 2 · DESCUBRÍ SU MUNDO</span>
                <h2 ref={heading} tabIndex={-1}>¡Lo escribiste muy bien!</h2>
                <p>Leé su ficha. ¡Respondé las preguntas para capturarlo y sumarlo a tu equipo!</p>
                <PokemonFacts pokemon={request.pokemon} />
                <button className="primary-button" onClick={() => setStage('quiz')}>¡Vamos a las preguntas! <span aria-hidden="true">→</span></button>
              </>}
              {stage === 'quiz' && question && <>
                <span className="eyebrow">PASO 3 · PREGUNTA {questionIndex + 1} DE {request.questions.length}</span>
                <div className="question-progress" aria-label={`Pregunta ${questionIndex + 1} de ${request.questions.length}`}>
                  {request.questions.map((_, index) => <span key={index} className={index <= questionIndex ? 'filled' : ''} />)}
                </div>
                <h2 ref={heading} tabIndex={-1}>{question.prompt}</h2>
                <p>Leé las opciones y elegí tu respuesta.</p>
                <div className="answers" role="group" aria-label="Opciones de respuesta">
                  {question.options.map((option) => <button key={option}
                    className={`answer-button ${selected === option ? answered ? 'correct' : 'incorrect' : ''}`}
                    disabled={answered} onClick={() => checkAnswer(option, question)}>
                    {option}<span aria-hidden="true">{selected === option ? answered ? '✓' : '↻' : '○'}</span>
                  </button>)}
                </div>
                <p className={`feedback ${answered ? 'success' : ''}`} role="status">{feedback}</p>
                {saveError && <p className="feedback" role="alert">{saveError}</p>}
                {answered && <button className="primary-button" onClick={questionIndex + 1 === request.questions.length ? capturePokemon : nextQuestion}>
                  {questionIndex + 1 === request.questions.length ? 'Reintentar captura' : 'Siguiente pregunta'} <span aria-hidden="true">→</span>
                </button>}
                <details className="review-facts"><summary>Volver a leer su ficha</summary><PokemonFacts pokemon={request.pokemon} /></details>
              </>}
              {stage === 'complete' && <>
                <span className="pokeball capture-ball" aria-hidden="true" />
                <span className="eyebrow">¡CAPTURA EXITOSA!</span>
                <h2 ref={heading} tabIndex={-1}>¡Capturaste a {request.pokemon.name}!</h2>
                <p>Respondiste todas las preguntas y <strong>{request.pokemon.name}</strong> se sumó a tu equipo.</p>
                <div className="achievement"><span aria-hidden="true">✓</span> Un nuevo amigo, muchas palabras nuevas.</div>
                <button className="primary-button" onClick={nextPokemon}>Conocer otro Pokémon <span aria-hidden="true">→</span></button>
                <a className="team-link" href="#/equipo">Ver mi equipo →</a>
                <p className="input-help">También podés descansar. ¡Hoy aprendiste un montón!</p>
              </>}
            </div>
          </>}
          </>}
        </section>
        <p className="encouragement"><span aria-hidden="true">♡</span> Sin reloj, sin presión. Solo ganas de aprender.</p>
        </> : page === 'team' ? <>
        <div className="team-intro">
          <span className="eyebrow">TUS COMPAÑEROS DE AVENTURA</span>
          <h1 ref={teamHeading} tabIndex={-1}>Mi equipo Pokémon<span>.</span></h1>
          <p>Descubrí todos los Pokémon por región. Los que todavía no capturaste aparecen en gris; elegí uno capturado para leer su ficha.</p>
          <a className="team-link" href="#/">← Volver a la aventura</a>
        </div>
        <section className="collection" aria-labelledby="collection-title">
          <div className="collection-heading">
            <div><span className="eyebrow">TU COLECCIÓN</span><h2 id="collection-title">Pokémon capturados</h2></div>
            <span>{progress.status === 'ready' ? `${completed.length} ${completed.length === 1 ? 'forma capturada' : 'formas capturadas'}` : 'Progreso no disponible'}</span>
          </div>
          <p>Cada forma cuenta por separado.</p>
          {progress.status === 'ready' && <CollectionCatalog completed={completed} />}
          {!confirmReset
            ? <button className="secondary-button" onClick={() => { setResetError(''); setConfirmReset(true) }}>Reiniciar progreso</button>
            : <div className="reset-confirm">
              <p>¿Querés borrar todo tu equipo y empezar de nuevo en Kanto? Esta acción no se puede deshacer.</p>
              <div><button className="secondary-button" onClick={() => { setConfirmReset(false); setResetError('') }}>Cancelar</button>
                <button className="danger-button" onClick={resetProgress}>Sí, borrar y reiniciar</button></div>
              {resetError && <p className="feedback" role="alert">{resetError}</p>}
            </div>}
        </section>
        </> : <>
        <div className="profile-intro">
          <a className="team-link" href="#/equipo">← Volver a mi equipo</a>
          {detail ? <>
            <span className="eyebrow">TU COMPAÑERO · REGIÓN {detail.region.toLocaleUpperCase('es')}</span>
            <h1 ref={teamHeading} tabIndex={-1}>{detail.pokemon.name}<span>.</span></h1>
            <p>#{String(detail.pokemon.id).padStart(3, '0')}{detail.pokemon.formName ? ` · ${detail.pokemon.formName}` : ''}</p>
          </> : <>
            <h1 ref={teamHeading} tabIndex={-1}>Ficha no disponible</h1>
            <p role="status">{progress.status === 'error'
              ? 'No pudimos leer tu progreso. Volvé a tu equipo para revisarlo.'
              : 'No encontramos este Pokémon en tu equipo.'}</p>
          </>}
        </div>
        {detail && <article className="profile-card" aria-label={`Ficha de ${detail.pokemon.name}`}>
          <div className="profile-portrait">
            <span className="eyebrow">UN AMIGO DE TU EQUIPO</span>
            <div className="pokemon-stage">
              <span className="orbit orbit-one" aria-hidden="true" /><span className="orbit orbit-two" aria-hidden="true" />
              <span className="sparkle sparkle-one" aria-hidden="true">✦</span><span className="sparkle sparkle-two" aria-hidden="true">✧</span>
              <PokemonPicture key={detail.identifier} pokemon={detail.pokemon} />
            </div>
            {detail.pokemon.imageIsRepresentative && <p className="pokemon-caption">Imagen de la forma habitual</p>}
            <span className="region-tag">REGIÓN · {detail.region.toLocaleUpperCase('es')}</span>
          </div>
          <div className="profile-facts"><PokemonFacts pokemon={detail.pokemon} /></div>
        </article>}
        </>}
      </main>
      <footer><span>Hecho para pequeños grandes lectores.</span><a href="https://pokeapi.co/" target="_blank" rel="noreferrer">Datos de PokéAPI ↗</a><span>Pokémon pertenece a Nintendo, Game Freak y Creatures.</span></footer>
    </div>
  )
}

export default Game
