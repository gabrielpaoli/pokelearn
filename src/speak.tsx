import { useEffect, useRef, useState } from 'react'
import { celebrate } from './celebration'
import { normalizeAnswer } from './pokemon'
import { PokemonImage } from './pokemon-image'
import type { CompletedPokemon } from './progress'

interface Recognition {
  lang: string
  maxAlternatives: number
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}

function recognitionClass(): (new () => Recognition) | undefined {
  const scope = window as unknown as Record<string, (new () => Recognition) | undefined>
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]!
}

/** Tolerante: el reconocimiento suele equivocarse con nombres de Pokémon. */
export function soundsLike(heard: string, name: string): boolean {
  const said = normalizeAnswer(heard)
  const target = normalizeAnswer(name)
  return said.includes(target) || distance(said, target) <= Math.max(1, Math.floor(target.length / 3))
}

export function SpeakGame({ completed }: { completed: CompletedPokemon[] }) {
  const [entry, setEntry] = useState(() => completed[Math.floor(Math.random() * completed.length)]!)
  const [feedback, setFeedback] = useState('')
  const [listening, setListening] = useState(false)
  const current = useRef<Recognition | null>(null)
  const Recognizer = recognitionClass()

  function stop() {
    const recognition = current.current
    if (!recognition) return
    recognition.onresult = recognition.onerror = recognition.onend = null
    recognition.abort()
    current.current = null
  }

  useEffect(() => stop, [])

  function listen() {
    if (!Recognizer) return
    stop()
    const recognition = new Recognizer()
    current.current = recognition
    recognition.lang = 'es-AR'
    recognition.maxAlternatives = 5
    recognition.onresult = (event) => {
      const heard = Array.from(event.results[0] ?? [], (alternative) => alternative.transcript)
      if (heard.some((text) => soundsLike(text, entry.pokemon.name))) {
        celebrate(entry.pokemon.id, entry.pokemon.id)
        setFeedback('¡Muy bien! Lo leíste genial.')
      } else setFeedback(`Escuché «${heard[0] ?? ''}». ¡Probá otra vez, despacito!`)
    }
    recognition.onerror = ({ error }) => setFeedback(error === 'not-allowed'
      ? 'Hay que darle permiso al micrófono en el navegador.'
      : 'No te escuché. Probá otra vez.')
    recognition.onend = () => setListening(false)
    setFeedback('')
    try {
      recognition.start()
      setListening(true)
    } catch (error) {
      console.warn('No se pudo usar el micrófono:', error)
      setFeedback('No pudimos usar el micrófono.')
    }
  }

  return <div className="gym-card">
    <PokemonImage key={entry.identifier} src={entry.pokemon.image} className="pokemon-image"
      alt={`Pokémon ${entry.pokemon.name}`} fallbackText="No pudimos cargar la imagen." fallbackClassName="image-error" />
    <h2>{entry.pokemon.name}</h2>
    {Recognizer
      ? <button type="button" className="primary-button" disabled={listening} onClick={listen}>
        {listening ? 'Te escucho...' : 'Leer en voz alta'} <span aria-hidden="true">🎤</span>
      </button>
      : <p>Este navegador no puede escuchar. Probá con Chrome o Safari.</p>}
    <p className="feedback" role="status">{feedback}</p>
    <button type="button" className="secondary-button" onClick={() => {
      stop()
      setListening(false)
      setFeedback('')
      setEntry(completed[Math.floor(Math.random() * completed.length)]!)
    }}>Otro Pokémon</button>
    <p className="input-help">Para reconocer la voz, el navegador puede enviar el audio a su proveedor (por ejemplo, Google o Apple).</p>
  </div>
}
