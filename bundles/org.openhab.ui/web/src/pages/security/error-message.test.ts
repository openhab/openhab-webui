import { describe, expect, it } from 'vitest'
import { ApiError } from '@/js/hey-api'
import { serverErrorMessage } from './error-message'

function apiError(status: number, body: string) {
  return new ApiError('Bad request', new Response(body, { status }))
}

describe('serverErrorMessage', () => {
  it('returns the message of an openHAB error response', async () => {
    const error = apiError(400, JSON.stringify({ error: { message: 'Cannot delete your own account.', 'http-code': 400 } }))
    expect(await serverErrorMessage(error, 'fallback')).toBe('Cannot delete your own account.')
  })

  it('escapes the message', async () => {
    const error = apiError(404, JSON.stringify({ error: { message: 'User not found: <b>' } }))
    expect(await serverErrorMessage(error, 'fallback')).toBe('User not found: &lt;b&gt;')
  })

  it('returns the fallback without a message', async () => {
    expect(await serverErrorMessage(apiError(500, 'not json'), 'fallback')).toBe('fallback')
    expect(await serverErrorMessage(apiError(400, '{}'), 'fallback')).toBe('fallback')
    expect(await serverErrorMessage(new Error('network'), 'fallback')).toBe('fallback')
  })
})
