import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { cachedSpriteUrl, PokemonImage } from './pokemon-image'

const sprite = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/25.png'
const cdnSprite = 'https://cdn.jsdelivr.net/gh/PokeAPI/sprites@master/sprites/pokemon/25.png'

it('uses the cache-friendly sprite CDN for PokeAPI images', () => {
  expect(cachedSpriteUrl(sprite)).toBe(cdnSprite)
  expect(cachedSpriteUrl('https://example.com/pokemon.png')).toBe('https://example.com/pokemon.png')
})

it('falls back to the original sprite URL if the CDN fails', () => {
  render(<PokemonImage src={sprite} alt="Pokémon Pikachu" className="pokemon-image"
    fallbackText="Sin imagen" fallbackClassName="image-error" />)
  const image = screen.getByRole('img', { name: 'Pokémon Pikachu' })
  expect(image).toHaveAttribute('src', cdnSprite)
  fireEvent.error(image)
  expect(screen.getByRole('img', { name: 'Pokémon Pikachu' })).toHaveAttribute('src', sprite)
  fireEvent.error(screen.getByRole('img', { name: 'Pokémon Pikachu' }))
  expect(screen.getByText('Sin imagen')).toBeVisible()
})
