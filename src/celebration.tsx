const CRIES = 'https://cdn.jsdelivr.net/gh/PokeAPI/cries@main/cries/pokemon/latest'

export async function playCry(resourceId: number, speciesId: number): Promise<void> {
  // Algunas formas no tienen grito propio: se usa el de la especie.
  for (const id of new Set([resourceId, speciesId])) {
    try {
      await new Audio(`${CRIES}/${id}.ogg`).play()
      return
    } catch (error) {
      console.warn('No se pudo reproducir el grito:', error)
    }
  }
}

let audio: AudioContext | undefined

function playFanfare(delay: number): void {
  if (typeof AudioContext === 'undefined') return
  audio ??= new AudioContext()
  void audio.resume()
  const start = audio.currentTime + delay
  for (const [index, frequency] of [523, 659, 784, 1047].entries()) {
    const oscillator = audio.createOscillator()
    const volume = audio.createGain()
    const at = start + index * 0.13
    oscillator.type = 'triangle'
    oscillator.frequency.value = frequency
    volume.gain.setValueAtTime(0.18, at)
    volume.gain.exponentialRampToValueAtTime(0.001, at + (index === 3 ? 0.6 : 0.15))
    oscillator.connect(volume).connect(audio.destination)
    oscillator.start(at)
    oscillator.stop(at + 0.6)
  }
}

// Debe llamarse desde un click: los celulares bloquean el sonido si no.
export function celebrate(resourceId: number, speciesId: number): void {
  playFanfare(0)
  void playCry(resourceId, speciesId)
}

const COLORS = ['#e79a71', '#db9d31', '#32664d', '#6fa8dc', '#c27ba0', '#f4d35e']

export function Confetti() {
  return <div className="confetti" aria-hidden="true">
    {Array.from({ length: 60 }, (_, index) => <span key={index} style={{
      left: `${(index * 37) % 100}%`,
      background: COLORS[index % COLORS.length],
      animationDelay: `${(index % 12) * 0.09}s`,
      animationDuration: `${2 + (index % 5) * 0.3}s`,
    }} />)}
  </div>
}
