import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  getSession: vi.fn(),
  onAuth: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: {
    signInWithOAuth: mocks.signIn, getSession: mocks.getSession,
    onAuthStateChange: mocks.onAuth, signOut: mocks.signOut,
  }, rpc: mocks.rpc }),
}))
vi.mock('./App', () => ({ Game: () => <div>Juego habilitado</div> }))

beforeEach(() => {
  localStorage.clear()
  vi.resetModules()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'public-key')
  mocks.signIn.mockReset().mockResolvedValue({ error: null })
  mocks.getSession.mockReset().mockResolvedValue({ data: { session: null }, error: null })
  mocks.onAuth.mockReset().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  mocks.rpc.mockReset().mockReturnValue({ abortSignal: () => ({
    single: async () => ({ data: { revision: 0, epoch: 'one', completed: [] }, error: null }),
  }) })
})

it('requiere iniciar sesión con Google antes de mostrar el juego', async () => {
  const { default: Account } = await import('./Account')
  render(<Account />)
  fireEvent.click(await screen.findByRole('button', { name: 'Ingresar con Google' }))
  expect(screen.queryByText('Juego habilitado')).not.toBeInTheDocument()
  expect(mocks.signIn).toHaveBeenCalledWith({
    provider: 'google', options: { redirectTo: new URL('./', window.location.href).href },
  })
})

it('abre el progreso correspondiente cuando existe una sesión', async () => {
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: 'one', email: 'test@example.com' } } }, error: null })
  const { default: Account } = await import('./Account')
  render(<Account />)
  expect(await screen.findByText('Juego habilitado')).toBeVisible()
  await waitFor(() => expect(screen.getByText('Progreso sincronizado')).toBeVisible())
})
