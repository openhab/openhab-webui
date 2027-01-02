import escape from 'lodash/escape'

import { ApiError } from '@/js/hey-api'

/**
 * Returns the message that the openHAB REST API puts into an error response, such as
 * `{ "error": { "message": "Cannot delete your own account.", "http-code": 400 } }`, or the fallback.
 * The message is escaped, because it can contain names of users, and toasts take HTML.
 *
 * @param error the error thrown by the API client
 * @param fallback the message to use when the response has none
 */
export async function serverErrorMessage(error: unknown, fallback: string): Promise<string> {
  if (!(error instanceof ApiError)) return fallback
  try {
    const body = (await error.response.clone().json()) as { error?: { message?: unknown } } | null
    const message = body?.error?.message
    return typeof message === 'string' && message ? escape(message) : fallback
  } catch {
    return fallback
  }
}
