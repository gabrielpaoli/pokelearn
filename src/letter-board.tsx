import { useState } from 'react'

export function lettersOf(word: string): string[] {
  return Array.from(word.normalize('NFC')).filter((char) => /[\p{L}\p{N}]/u.test(char))
}

function shuffle(letters: string[]): string[] {
  const result = [...letters]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[other]] = [result[other]!, result[index]!]
  }
  // Nunca mostrar las letras ya en orden.
  if (result.join('') === letters.join('')) result.push(result.shift()!)
  return result
}

export function LetterBoard({ name, value, onChange }: {
  name: string
  value: string
  onChange: (value: string) => void
}) {
  const words = name.split(/[\s-]+/).map(lettersOf).filter((word) => word.length > 0)
  const [tiles] = useState(() => shuffle(words.flat()))
  const chosen = Array.from(value)

  const used = new Set<number>()
  for (const letter of chosen) {
    const index = tiles.findIndex((tile, position) => tile === letter && !used.has(position))
    used.add(index)
  }

  let slot = 0
  return (
    <div className="letter-board">
      <p className="sr-only" role="status">Tu nombre armado: {value || 'vacío'}</p>
      <div className="letter-slots" aria-hidden="true">
        {words.map((word, wordIndex) => <span key={wordIndex} className="letter-word">
          {word.map(() => {
            const index = slot++
            return <span key={index} className="letter-slot">{chosen[index]}</span>
          })}
        </span>)}
      </div>
      <div className="letter-tiles" role="group" aria-label="Letras para armar el nombre">
        {tiles.map((letter, index) => <button key={index} type="button" className="letter-tile"
          disabled={used.has(index)} onClick={() => onChange(value + letter)}>{letter}</button>)}
      </div>
      <div className="letter-actions">
        <button type="button" className="secondary-button" disabled={!value}
          onClick={() => onChange(chosen.slice(0, -1).join(''))}>⌫ Borrar letra</button>
        <button type="button" className="secondary-button" disabled={!value}
          onClick={() => onChange('')}>Empezar de nuevo</button>
      </div>
    </div>
  )
}
