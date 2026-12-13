import type { AuthState } from './protocol'

export function hostAuthState(store: { user: { name: string; roles?: string[] } | null; noAuth: boolean }): AuthState {
  const { user, noAuth } = store
  return { user: user ? { name: user.name, roles: [...(user.roles ?? [])] } : null, noAuth }
}
