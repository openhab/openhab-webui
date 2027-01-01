import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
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
vi.mock('@/api', () => ({
  getLlmTools: vi.fn().mockResolvedValue([]),
  getConversationById: vi.fn(),
  deleteConversationById: vi.fn(),
  interpretTextByDefaultInterpreter: vi.fn()
}))
vi.mock('@/components/chat/chat-tool-widget.vue', () => ({ default: { render: () => null } }))

import * as api from '@/api'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { ApiError } from '@/js/hey-api.ts'
import ChatCore from './chat-core.vue'

const getConversationById = vi.mocked(api.getConversationById)
const deleteConversationById = vi.mocked(api.deleteConversationById)
const interpret = vi.mocked(api.interpretTextByDefaultInterpreter)

function history(...contents: string[]): any {
  return { messages: contents.map((content, idx) => ({ id: idx + 1, role: 'OPENHAB', content })) }
}

function httpError(status: number) {
  return new ApiError(`HTTP ${status}`, { status } as Response)
}

function pending() {
  let resolve: (value: unknown) => void = () => {}
  let reject: (reason: unknown) => void = () => {}
  const promise: any = new Promise((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function mountChatCore(conversationId: string, userName?: string, stubs: Record<string, any> = {}) {
  return mount(ChatCore, {
    props: { conversationId, userName },
    global: {
      stubs: {
        'f7-messages': { template: '<div><slot /></div>' },
        'f7-message': { template: '<div class="message"><slot name="text" /></div>' },
        'f7-messagebar': true,
        'f7-preloader': true,
        'f7-link': true,
        'f7-popover': true,
        'f7-list': true,
        'f7-list-item': true,
        'f7-toggle': true,
        'chat-welcome': true,
        ...stubs
      }
    }
  })
}

/** Renders the settings popover, so that its button to clear the conversation can be clicked. */
const SETTINGS_STUBS = {
  'f7-messagebar': { template: '<div><slot name="inner-end" /></div>' },
  'f7-link': { template: '<a><slot /></a>' },
  'f7-popover': { template: '<div><slot /></div>' },
  'f7-list': { template: '<div><slot /></div>' },
  'f7-list-item': { template: '<div><slot name="after" /></div>' }
}

/** Loads the chat, sends a message and clears the conversation. */
async function loadSendAndClear(userName?: string) {
  vi.mocked(showConfirmDialog).mockResolvedValue(true)
  interpret.mockResolvedValue('Light is on' as any)
  const wrapper = mountChatCore('ui-chat-test', userName, SETTINGS_STUBS)
  await flushPromises()
  await send(wrapper, 'Turn on the light')
  await wrapper.find('#chat-clear-button').trigger('click')
  await flushPromises()
}

async function send(wrapper: VueWrapper, text: string) {
  wrapper.findComponent({ name: 'ChatWelcome' }).vm.$emit('select', text)
  await flushPromises()
}

let messageId = 100

/** Passes a new assistant message to the chat's event stream, with the owner the server adds. */
async function receive(text: string, owner?: string, id = ++messageId) {
  const onEvent = sse.connect.mock.lastCall?.[2]
  onEvent({ payload: JSON.stringify({ conversationId: 'ui-chat-test', messageId: id, role: 'OPENHAB', text, owner }) })
  await flushPromises()
}

function count(html: string, text: string) {
  return html.split(text).length - 1
}

describe('chat-core.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getConversationById.mockReset().mockResolvedValue(history())
    interpret.mockReset()
  })

  it('removes script from the messages it shows', async () => {
    getConversationById.mockResolvedValue({
      messages: [
        { id: 2, role: 'OPENHAB', content: 'The <b>door</b> is <img src="x" onerror="alert(2)">open' },
        { id: 1, role: 'USER', content: 'Hi<img src="x" onerror="alert(1)">' }
      ]
    } as any)
    const wrapper = mountChatCore('ui-chat-test')
    await flushPromises()

    const html = wrapper.html()
    expect(html).toContain('<b>door</b>')
    expect(html).toContain('Hi<img src="x">')
    expect(html).not.toContain('onerror')
  })

  it('shows new messages of the signed-in user, and not those of other owners with the same id', async () => {
    const wrapper = mountChatCore('ui-chat-test', 'alice')
    await flushPromises()

    await receive('From visitors', 'anonymous')
    await receive('From bob', 'user:bob')
    await receive('From a rule', 'none')
    await receive('Without an owner')
    await receive('From alice', 'user:alice')

    const html = wrapper.html()
    expect(html).toContain('From alice')
    expect(html).not.toContain('From visitors')
    expect(html).not.toContain('From bob')
    expect(html).not.toContain('From a rule')
    expect(html).not.toContain('Without an owner')
  })

  it('shows new messages of visitors without credentials, and not those of other owners with the same id', async () => {
    const wrapper = mountChatCore('ui-chat-test')
    await flushPromises()

    await receive('From alice', 'user:alice')
    await receive('From a rule', 'none')
    await receive('Without an owner')
    await receive('From visitors', 'anonymous')

    const html = wrapper.html()
    expect(html).toContain('From visitors')
    expect(html).not.toContain('From alice')
    expect(html).not.toContain('From a rule')
    expect(html).not.toContain('Without an owner')
  })

  it('shows the history after sending when the server files the message under another owner, as with Basic authentication', async () => {
    const reply = pending()
    const reload = pending()
    interpret.mockReturnValueOnce(reply.promise)
    getConversationById.mockResolvedValueOnce(history()).mockReturnValueOnce(reload.promise)
    const wrapper = mountChatCore('ui-chat-test')
    await flushPromises()

    await send(wrapper, 'Turn on the light')
    await receive('Light is on', 'user:alice')
    expect(wrapper.html()).not.toContain('Light is on')

    reply.resolve('Light is on')
    await flushPromises()
    expect(getConversationById).toHaveBeenLastCalledWith({ id: 'ui-chat-test' })
    expect(wrapper.find('.chat-loading-container').exists()).toBe(false)

    reload.resolve(history('Turn on the light', 'Light is on'))
    await flushPromises()
    expect(wrapper.html()).toContain('Light is on')
    expect(wrapper.find('.message[typing]').exists()).toBe(false)
  })

  it("shows an error and lets the user send again when the server refuses a signed-in user's message, as during a token refresh", async () => {
    interpret.mockRejectedValueOnce(httpError(404)).mockResolvedValueOnce('Light is on' as any)
    const wrapper = mountChatCore('ui-chat-test', 'alice')
    await flushPromises()

    await send(wrapper, 'Turn on the light')
    expect(showToast).toHaveBeenCalledWith('chat.errorMessage')
    expect(wrapper.find('.message').exists()).toBe(false)

    await send(wrapper, 'Turn on the light')
    expect(interpret).toHaveBeenCalledTimes(2)
  })

  it('names the signed-in user as the owner when it loads, sends to and clears the conversation', async () => {
    await loadSendAndClear('alice')

    const conversation = { id: 'ui-chat-test', owner: 'user:alice' }
    expect(getConversationById.mock.calls.map(([args]) => args)).toEqual([conversation, conversation])
    expect(interpret).toHaveBeenCalledWith(expect.objectContaining({ conversation: 'ui-chat-test', owner: 'user:alice' }), {
      parseAs: 'text'
    })
    expect(deleteConversationById).toHaveBeenCalledWith(conversation)
  })

  it('names no owner for visitors without credentials, so that the server uses the caller', async () => {
    await loadSendAndClear()

    expect(getConversationById).toHaveBeenCalledTimes(2)
    expect(getConversationById.mock.calls.map(([args]) => args.owner)).toEqual([undefined, undefined])
    expect(interpret).toHaveBeenCalledTimes(1)
    expect(interpret.mock.calls[0][0].owner).toBeUndefined()
    expect(deleteConversationById).toHaveBeenCalledTimes(1)
    expect(deleteConversationById.mock.calls[0][0].owner).toBeUndefined()
  })

  it('keeps the typing indicator until the request returns, also when the reply arrives first as an event', async () => {
    const reply = pending()
    interpret.mockReturnValueOnce(reply.promise)
    getConversationById.mockResolvedValueOnce(history()).mockResolvedValueOnce(history('Turn on the light', 'Light is on'))
    const wrapper = mountChatCore('ui-chat-test', 'alice')
    await flushPromises()

    await send(wrapper, 'Turn on the light')
    await receive('Light is on', 'user:alice')
    expect(wrapper.find('.message[typing]').exists()).toBe(true)

    reply.resolve('Light is on')
    await flushPromises()
    expect(wrapper.find('.message[typing]').exists()).toBe(false)
  })

  it('shows each message once when the history after sending repeats messages from events', async () => {
    const reply = pending()
    interpret.mockReturnValueOnce(reply.promise)
    getConversationById.mockResolvedValueOnce(history()).mockResolvedValueOnce(history('Turn on the light', 'Light is on'))
    const wrapper = mountChatCore('ui-chat-test', 'alice')
    await flushPromises()

    await send(wrapper, 'Turn on the light')
    await receive('Light is on', 'user:alice', 2)
    expect(count(wrapper.html(), 'Light is on')).toBe(1)

    reply.resolve('Light is on')
    await flushPromises()
    expect(count(wrapper.html(), 'Light is on')).toBe(1)
    expect(wrapper.find('.message[typing]').exists()).toBe(false)
  })

  it('lets the user send again after sending fails, and loads the history', async () => {
    interpret.mockRejectedValue(httpError(500))
    const wrapper = mountChatCore('ui-chat-test')
    await flushPromises()

    await send(wrapper, 'Turn on the light')
    expect(showToast).toHaveBeenCalledWith('chat.errorMessage')
    expect(getConversationById).toHaveBeenCalledTimes(2)

    await send(wrapper, 'Turn on the light')
    expect(interpret).toHaveBeenCalledTimes(2)
  })

  it('ignores the history loaded after sending when the id has changed since', async () => {
    const reload = pending()
    interpret.mockResolvedValue('Light is on' as any)
    getConversationById.mockResolvedValueOnce(history()).mockReturnValueOnce(reload.promise).mockResolvedValueOnce(history('New history'))
    const wrapper = mountChatCore('ui-chat-old')
    await flushPromises()
    await send(wrapper, 'Turn on the light')

    await wrapper.setProps({ conversationId: 'ui-chat-new' })
    await flushPromises()
    reload.resolve(history('Old reply'))
    await flushPromises()

    expect(wrapper.html()).toContain('New history')
    expect(wrapper.html()).not.toContain('Old reply')
    expect(wrapper.find('.chat-loading-container').exists()).toBe(false)
  })

  it('ignores history that arrives late for an old id', async () => {
    const oldHistory = pending()
    getConversationById.mockReturnValueOnce(oldHistory.promise).mockResolvedValueOnce(history('New history'))
    const wrapper = mountChatCore('ui-chat-old')
    await flushPromises()

    await wrapper.setProps({ conversationId: 'ui-chat-new' })
    await flushPromises()
    oldHistory.resolve(history('Old history'))
    await flushPromises()

    expect(wrapper.html()).toContain('New history')
    expect(wrapper.html()).not.toContain('Old history')
  })

  it('ignores an error that arrives late for an old id', async () => {
    const oldHistory = pending()
    getConversationById.mockReturnValueOnce(oldHistory.promise).mockResolvedValueOnce(history('New history'))
    const wrapper = mountChatCore('ui-chat-old')
    await flushPromises()

    await wrapper.setProps({ conversationId: 'ui-chat-new' })
    await flushPromises()
    oldHistory.reject(httpError(404))
    await flushPromises()

    expect(wrapper.html()).toContain('New history')
  })

  it('shows the loading state until the history of the current id arrives', async () => {
    const oldHistory = pending()
    const newHistory = pending()
    getConversationById.mockReturnValueOnce(oldHistory.promise).mockReturnValueOnce(newHistory.promise)
    const wrapper = mountChatCore('ui-chat-old')
    await flushPromises()
    await wrapper.setProps({ conversationId: 'ui-chat-new' })
    await flushPromises()

    oldHistory.resolve(history('Old history'))
    await flushPromises()
    expect(wrapper.find('.chat-loading-container').exists()).toBe(true)

    newHistory.resolve(history('New history'))
    await flushPromises()
    expect(wrapper.find('.chat-loading-container').exists()).toBe(false)
    expect(wrapper.html()).toContain('New history')
  })

  it('does not show the old messages when the history of a new id cannot be loaded', async () => {
    getConversationById.mockResolvedValueOnce(history('Old history')).mockRejectedValueOnce(httpError(500))
    const wrapper = mountChatCore('ui-chat-old')
    await flushPromises()
    expect(wrapper.html()).toContain('Old history')

    await wrapper.setProps({ conversationId: 'ui-chat-new' })
    await flushPromises()

    expect(wrapper.html()).not.toContain('Old history')
  })
})
