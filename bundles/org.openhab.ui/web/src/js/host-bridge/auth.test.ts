import { describe, expect, it } from 'vitest'
import { hostAuthState } from './auth'

describe('hostAuthState', () => {
  it('sends the signed-in user with their roles', () => {
    expect(hostAuthState({ user: { name: 'dan', roles: ['administrator'] }, noAuth: false })).toEqual({
      user: { name: 'dan', roles: ['administrator'] },
      noAuth: false
    })
  })

  it('sends an empty role list for a user without roles', () => {
    expect(hostAuthState({ user: { name: 'guest' }, noAuth: false }).user).toEqual({ name: 'guest', roles: [] })
  })

  it('sends a null user when nobody is signed in, and whether the server has sign-in', () => {
    expect(hostAuthState({ user: null, noAuth: false })).toEqual({ user: null, noAuth: false })
    expect(hostAuthState({ user: null, noAuth: true })).toEqual({ user: null, noAuth: true })
  })
})
