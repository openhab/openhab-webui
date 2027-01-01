import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { reactive, ref } from 'vue'

vi.mock('framework7-vue', () => ({ f7: { device: { desktop: false } } }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, mergeLocaleMessage: vi.fn() }) }))
vi.mock('@/js/i18n', () => ({ loadLocaleMessages: vi.fn() }))
vi.mock('@/js/dialog-promises', () => ({ showToast: vi.fn(), showConfirmDialog: vi.fn() }))
vi.mock('@/js/hey-api.ts', () => ({
  ApiError: class ApiError extends Error {
    response: Response
    constructor(message: string, response: Response) {
      super(message)
      this.response = response
    }
  }
}))
const sse = vi.hoisted(() => ({ connect: vi.fn<(...args: any[]) => object>(() => ({})), close: vi.fn() }))
vi.mock('@/js/openhab/sse', () => ({ default: sse }))
vi.mock('@/js/stores/useStatesStore.ts', () => ({
  useStatesStore: () => ({ startTrackingStates: vi.fn(), stopTrackingStates: vi.fn() })
}))
vi.mock('@/js/stores/useUIOptionsStore.ts', () => {
  const store = reactive({ assistSelectedLlmTools: ref<string[]>([]), assistShowGenericToolVisualisation: ref(false) })
  return { useUIOptionsStore: () => store }
})
vi.mock('@/js/stores/useUserStore', () => {
  const store = reactive({ user: null as { name: string } | null })
  return { useUserStore: () => store }
})
vi.mock('@/api', () => ({
  getVoiceInterpreters: vi.fn().mockResolvedValue([{ id: 'chatgpthli' }]),
  getLlmTools: vi.fn().mockResolvedValue([]),
  getConversationById: vi.fn(),
  interpretTextByDefaultInterpreter: vi.fn()
}))
vi.mock('@/components/chat/chat-tool-widget.vue', () => ({ default: { render: () => null } }))

import * as api from '@/api'
import ChatCore from '@/components/chat/chat-core.vue'
import { chatConversationId } from '@/components/chat/chat-conversation-id'
import { useUserStore } from '@/js/stores/useUserStore'
import ChatPage from './chat-page.vue'

async function mountChatCore() {
  const wrapper = mount(ChatPage, {
    props: { f7router: {} as any },
    global: {
      stubs: {
        'f7-page': { template: '<div><slot /></div>' },
        'f7-navbar': true,
        'oh-nav-content': true,
        'f7-icon': true,
        'f7-button': true,
        'f7-messages': { template: '<div><slot /></div>' },
        'f7-message': { template: '<div class="message"><slot name="text" /></div>' },
        'f7-messagebar': true,
        'f7-preloader': true,
        'f7-link': true,
        'f7-popover': true,
        'f7-list': true,
        'f7-list-item': true,
        'f7-toggle': true,
        'chat-welcome': true
      }
    }
  })
  await flushPromises()
  return wrapper.findComponent(ChatCore)
}

/** Passes new assistant messages to the chat's event stream: one of the visitors' and one of alice's. */
async function receiveFromVisitorsAndAlice() {
  const onEvent = sse.connect.mock.lastCall?.[2]
  onEvent({ payload: JSON.stringify({ messageId: 1, role: 'OPENHAB', text: 'From visitors', owner: 'anonymous' }) })
  onEvent({ payload: JSON.stringify({ messageId: 2, role: 'OPENHAB', text: 'From alice', owner: 'user:alice' }) })
  await flushPromises()
}

describe('chat-page.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.getConversationById)
      .mockReset()
      .mockResolvedValue({ messages: [] } as any)
    localStorage.clear()
    useUserStore().user = null
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('lets visitors without credentials chat in their own conversation', async () => {
    const chatCore = await mountChatCore()

    expect(chatCore.props('conversationId')).toBe(chatConversationId())
  })

  it('uses the conversation of the signed-in user', async () => {
    useUserStore().user = { name: 'alice' }

    const id = (await mountChatCore()).props('conversationId')

    expect(id).toBe(chatConversationId('alice'))
    expect(id).not.toBe(chatConversationId())
  })

  it('switches to the conversation of a user who signs in', async () => {
    const chatCore = await mountChatCore()

    useUserStore().user = { name: 'alice' }
    await flushPromises()

    const id = chatConversationId('alice')
    expect(chatCore.props('conversationId')).toBe(id)
    expect(sse.connect).toHaveBeenLastCalledWith(
      `/rest/events?topics=openhab/conversations/${id}/messageadded`,
      [],
      expect.any(Function),
      expect.any(Function)
    )
    await receiveFromVisitorsAndAlice()
    expect(chatCore.html()).toContain('From alice')
    expect(chatCore.html()).not.toContain('From visitors')
  })

  it('shows the chat over plain http, where crypto.randomUUID is missing', async () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })

    const chatCore = await mountChatCore()

    expect(chatCore.exists()).toBe(true)
    expect(chatCore.props('conversationId')).toMatch(/^ui-chat-[0-9a-f]{32}$/)
  })

  it('shows new messages of the visitors to visitors without credentials, and not those of a user', async () => {
    const chatCore = await mountChatCore()

    await receiveFromVisitorsAndAlice()

    expect(chatCore.html()).toContain('From visitors')
    expect(chatCore.html()).not.toContain('From alice')
  })

  it('shows new messages of the signed-in user, and not those of visitors', async () => {
    useUserStore().user = { name: 'alice' }
    const chatCore = await mountChatCore()

    await receiveFromVisitorsAndAlice()

    expect(chatCore.html()).toContain('From alice')
    expect(chatCore.html()).not.toContain('From visitors')
  })
})
