import { describe, it, expect, vi } from 'vitest'
import { clearAccessToken, getAccessToken, onAccessTokenSet, setAccessToken } from './auth'

describe('onAccessTokenSet', () => {
  it('should notify listeners when a token is set, until they are removed', () => {
    const listener = vi.fn()
    const removeListener = onAccessTokenSet(listener)

    setAccessToken('token-1')
    expect(listener).toHaveBeenCalledTimes(1)

    setAccessToken('')
    clearAccessToken()
    expect(listener).toHaveBeenCalledTimes(1)

    removeListener()
    setAccessToken('token-2')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('should set the token and notify other listeners if a listener throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const removeFailing = onAccessTokenSet(() => {
      throw new Error('listener failed')
    })
    const listener = vi.fn()
    const removeListener = onAccessTokenSet(listener)

    expect(() => setAccessToken('token-3')).not.toThrow()
    expect(getAccessToken()).toBe('token-3')
    expect(listener).toHaveBeenCalledTimes(1)

    removeFailing()
    removeListener()
    vi.restoreAllMocks()
  })
})
