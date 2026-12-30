import { useState } from 'react'

const rawSpritePattern = /^https:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/([^/]+)\/(.+)$/
const cdnSpritePattern = /^https:\/\/cdn\.jsdelivr\.net\/gh\/PokeAPI\/sprites@([^/]+)\/(.+)$/

export function cachedSpriteUrl(url: string): string {
  const match = rawSpritePattern.exec(url)
  return match ? `https://cdn.jsdelivr.net/gh/PokeAPI/sprites@${match[1]}/${match[2]}` : url
}

function originalSpriteUrl(url: string): string | null {
  const match = cdnSpritePattern.exec(url)
  return match ? `https://raw.githubusercontent.com/PokeAPI/sprites/${match[1]}/${match[2]}` : null
}

interface PokemonImageProps {
  src: string | null
  alt: string
  className: string
  loading?: 'eager' | 'lazy'
  fallbackText: string
  fallbackClassName: string
}

export function PokemonImage({
  src, alt, className, loading, fallbackText, fallbackClassName,
}: PokemonImageProps) {
  const [failure, setFailure] = useState<{ src: string; stage: 'fallback' | 'failed' } | null>(null)
  if (!src) return <span className={fallbackClassName}>{fallbackText}</span>

  const cachedUrl = cachedSpriteUrl(src)
  const fallbackUrl = originalSpriteUrl(cachedUrl)
  const failed = failure?.src === src && failure.stage === 'failed'
  if (failed) return <span className={fallbackClassName}>{fallbackText}</span>

  const useFallback = failure?.src === src && failure.stage === 'fallback'
  return (
    <img
      className={className}
      src={useFallback ? fallbackUrl ?? cachedUrl : cachedUrl}
      alt={alt}
      loading={loading}
      decoding="async"
      onError={() => {
        if (!useFallback && fallbackUrl) setFailure({ src, stage: 'fallback' })
        else setFailure({ src, stage: 'failed' })
      }}
    />
  )
}
