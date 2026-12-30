import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { celebrate } from './celebration'
import { lettersOf } from './letter-board'
import type { CompletedPokemon } from './progress'

const SIZE = 300

/** Compara los píxeles (RGBA) de la letra guía con los del trazo. */
export function traceIsGood(guide: Uint8ClampedArray, drawn: Uint8ClampedArray): boolean {
  let letter = 0
  let covered = 0
  let stroke = 0
  for (let alpha = 3; alpha < guide.length; alpha += 4) {
    const inLetter = guide[alpha]! > 0
    const painted = drawn[alpha]! > 0
    if (inLetter) letter++
    if (painted) stroke++
    if (inLetter && painted) covered++
  }
  return letter > 0 && covered / letter >= 0.55 && covered / stroke >= 0.5
}

function TracePad({ letter, onDone }: { letter: string; onDone: () => void }) {
  const guide = useRef<HTMLCanvasElement>(null)
  const pad = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    const context = guide.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, SIZE, SIZE)
    context.font = '700 250px Outfit, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = '#cdd9c3'
    context.fillText(letter, SIZE / 2, SIZE / 2 + 10)
  }, [letter])

  function paint(event: PointerEvent<HTMLCanvasElement>, start: boolean) {
    if (!start && !drawing.current) return
    const context = event.currentTarget.getContext('2d')
    if (!context) return
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) * SIZE / box.width
    const y = (event.clientY - box.top) * SIZE / box.height
    if (start) {
      drawing.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
      context.lineWidth = 26
      context.lineCap = 'round'
      context.lineJoin = 'round'
      context.strokeStyle = '#32664d'
      context.beginPath()
      context.moveTo(x, y)
      setFeedback('')
    }
    context.lineTo(x, y)
    context.stroke()
  }

  function clear() {
    pad.current?.getContext('2d')?.clearRect(0, 0, SIZE, SIZE)
    setFeedback('')
  }

  function check() {
    const guidePixels = guide.current?.getContext('2d')?.getImageData(0, 0, SIZE, SIZE).data
    const drawnPixels = pad.current?.getContext('2d')?.getImageData(0, 0, SIZE, SIZE).data
    if (guidePixels && drawnPixels && traceIsGood(guidePixels, drawnPixels)) onDone()
    else setFeedback('¡Casi! Pintá toda la letra sin salirte mucho.')
  }

  return <>
    <div className="trace-pad">
      <canvas ref={guide} width={SIZE} height={SIZE} aria-hidden="true" />
      <canvas ref={pad} width={SIZE} height={SIZE} role="img" aria-label={`Dibujá la letra ${letter}`}
        onPointerDown={(event) => paint(event, true)} onPointerMove={(event) => paint(event, false)}
        onPointerUp={() => { drawing.current = false }} onPointerCancel={() => { drawing.current = false }} />
    </div>
    <p className="feedback" role="status">{feedback}</p>
    <div className="letter-actions">
      <button type="button" className="secondary-button" onClick={clear}>Borrar</button>
      <button type="button" className="secondary-button" onClick={check}>¡Listo!</button>
    </div>
    <button type="button" className="mode-toggle" onClick={onDone}>Saltar esta letra</button>
  </>
}

export function TraceGame({ completed }: { completed: CompletedPokemon[] }) {
  const [entry, setEntry] = useState(() => completed[Math.floor(Math.random() * completed.length)]!)
  const [index, setIndex] = useState(0)
  const letters = lettersOf(entry.pokemon.name).map((letter) => letter.toLocaleUpperCase('es'))
  const letter = letters[index]

  return <div className="gym-card">
    <p className="sentence">{letters.map((item, position) =>
      <span key={position} className={position === index ? 'blank' : undefined}>{item}</span>)}</p>
    {letter !== undefined
      ? <TracePad key={`${entry.identifier}-${index}`} letter={letter} onDone={() => {
        if (index + 1 === letters.length) celebrate(entry.pokemon.id, entry.pokemon.id)
        setIndex(index + 1)
      }} />
      : <>
        <h2>¡Escribiste {entry.pokemon.name}!</h2>
        <button type="button" className="primary-button" onClick={() => {
          setEntry(completed[Math.floor(Math.random() * completed.length)]!)
          setIndex(0)
        }}>Otro nombre <span aria-hidden="true">→</span></button>
        <a className="team-link" href="#/juegos">Elegir otro juego</a>
      </>}
  </div>
}
