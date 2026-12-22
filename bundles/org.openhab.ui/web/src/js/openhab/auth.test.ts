import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('framework7-vue', () => ({ f7: {} }))
vi.mock('@/js/stores/useUserStore', () => ({ useUserStore: () => ({ user: null }) }))

import { setAccessToken, clearAccessToken, onAccessTokenChange } from './auth'

describe('access token listeners', () => {
  beforeEach(() => {
    clearAccessToken()
  })

  it('notifies listeners when a new access token is set', () => {
    const listener = vi.fn()
    const remove = onAccessTokenChange(listener)

    setAccessToken('token-1')
    expect(listener).toHaveBeenCalledExactlyOnceWith('token-1')

    // setting the same token again is not a change
    setAccessToken('token-1')
    expect(listener).toHaveBeenCalledTimes(1)

    setAccessToken('token-2')
    expect(listener).toHaveBeenLastCalledWith('token-2')
    expect(listener).toHaveBeenCalledTimes(2)

    remove()
  })

  it('does not notify listeners when the token is cleared or after they were removed', () => {
    const listener = vi.fn()
    const remove = onAccessTokenChange(listener)

    clearAccessToken()
    expect(listener).not.toHaveBeenCalled()

    remove()
    setAccessToken('token-1')
    expect(listener).not.toHaveBeenCalled()
  })

  it('notifies remaining listeners when one of them throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const failing = onAccessTokenChange(() => {
      throw new Error('failure')
    })
    const listener = vi.fn()
    const remove = onAccessTokenChange(listener)

    setAccessToken('token-1')
    expect(listener).toHaveBeenCalledExactlyOnceWith('token-1')

    failing()
    remove()
  })
})
