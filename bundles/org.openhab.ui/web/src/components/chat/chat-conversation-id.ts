/**
 * Returns this browser's chat conversation id for a user, or for visitors without credentials if no user name is given,
 * creating a random one the first time. All visitors share one set of conversations on the server, so a random id keeps
 * the chats of different browsers apart.
 */
export function chatConversationId(userName?: string, storage: Storage = localStorage): string {
  const key = userName === undefined ? 'openhab.ui:chat.conversationId' : `openhab.ui:chat.conversationId.${userName}`
  const stored = storage.getItem(key)
  if (stored) return stored
  // crypto.randomUUID() is missing on plain http, where the Main UI often runs.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  const id = `ui-chat-${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`
  storage.setItem(key, id)
  return id
}
