import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { chatConversationId } from './chat-conversation-id'

const RANDOM_ID = /^ui-chat-[0-9a-f]{32}$/

describe('chatConversationId', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('creates a random id', () => {
    expect(chatConversationId('alice')).toMatch(RANDOM_ID)
    expect(chatConversationId()).toMatch(RANDOM_ID)
  })

  it('creates an id over plain http, where crypto.randomUUID is missing', () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })

    expect(chatConversationId()).toMatch(RANDOM_ID)
  })

  it('creates a different id in each browser', () => {
    expect(chatConversationId('alice', localStorage)).not.toBe(chatConversationId('alice', sessionStorage))
    expect(chatConversationId(undefined, localStorage)).not.toBe(chatConversationId(undefined, sessionStorage))
  })

  it('keeps the id of a user', () => {
    expect(chatConversationId('alice')).toBe(chatConversationId('alice'))
  })

  it('keeps the id of visitors without credentials', () => {
    expect(chatConversationId()).toBe(chatConversationId())
  })

  it('gives each user their own id', () => {
    expect(chatConversationId('alice')).not.toBe(chatConversationId('bob'))
  })

  it('gives visitors without credentials an id separate from every user', () => {
    const names = ['alice', '', 'undefined']
    const userIds = names.map((name) => chatConversationId(name))

    expect(userIds).not.toContain(chatConversationId())
    expect(names.map((name) => chatConversationId(name))).toEqual(userIds)
  })
})
