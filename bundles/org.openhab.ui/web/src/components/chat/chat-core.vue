<template>
  <div class="chat-core-wrapper">
    <!-- Loading spinner for initial conversation load -->
    <div v-if="loading" class="chat-loading-container">
      <f7-preloader color="blue" size="40" />
    </div>

    <template v-else>
      <div class="chat-messages-container">
        <!-- Welcome Screen (when no messages exist) -->
        <chat-welcome
          v-if="messages.length === 0"
          :title="t('chat.welcomeTitle')"
          :subtitle="t('chat.welcomeSubtitle')"
          :suggestion-header="t('chat.suggestionHeader')"
          :suggestions="suggestions"
          @select="sendSuggestion" />

        <!-- Messages Feed -->
        <f7-messages v-else ref="messagesList" class="chat-messages-list">
          <!-- Typing/Thinking Indicator -->
          <f7-message v-if="busy" type="received" :typing="true" :first="true" :last="true" :tail="true" />

          <!-- Render in reverse order (with flex-direction: column-reverse) so most recent message is rendered first -->
          <template v-for="(msg, idx) in messages" :key="msg.id">
            <!-- User Message -->
            <f7-message
              v-if="msg.role === 'USER'"
              type="sent"
              color="blue"
              :first="isFirst(idx)"
              :last="isLast(idx)"
              :tail="isTail('USER', idx)">
              <template v-if="msg.content" #text>
                <span v-html="chatMessageHtml(msg.content)"></span>
              </template>
            </f7-message>

            <!-- openHAB Response -->
            <f7-message
              v-else-if="msg.role === 'OPENHAB'"
              type="received"
              :first="isFirst(idx)"
              :last="isLast(idx)"
              :tail="isTail('OPENHAB', idx)">
              <template v-if="msg.content" #text>
                <span v-html="chatMessageHtml(msg.content)"></span>
              </template>
            </f7-message>

            <!-- Tool Call -->
            <chat-tool-widget v-else-if="msg.role === 'TOOL_CALL' && isSpecialToolCall(msg.content)" :content="msg.content" />
            <chat-tool-call v-else-if="msg.role === 'TOOL_CALL' && assistShowGenericToolVisualisation" :content="msg.content" />

            <!-- Tool Return -->
            <chat-tool-return
              v-else-if="msg.role === 'TOOL_RETURN' && !isSpecialToolReturn(idx) && assistShowGenericToolVisualisation"
              :content="msg.content" />
          </template>
        </f7-messages>
      </div>

      <f7-messagebar
        ref="messagebar"
        class="chat-messagebar"
        v-model:value="messageText"
        :placeholder="t('chat.inputPlaceholder')"
        :resize-page="false">
        <template #inner-end>
          <f7-link
            id="chat-settings-button"
            icon-size="22"
            icon-color="gray"
            icon-ios="f7:gear_alt_fill"
            icon-aurora="f7:gear_alt_fill"
            icon-md="material:settings"
            popover-open="#chat-settings-popover">
            <!-- Settings Popover -->
            <f7-popover id="chat-settings-popover" class="chat-settings-popover">
              <f7-list dividers>
                <f7-list-item :title="t('chat.settingsTitle')">
                  <template #after>
                    <f7-link
                      v-if="conversationId"
                      id="chat-clear-button"
                      icon-ios="f7:trash"
                      icon-aurora="f7:trash"
                      icon-md="material:delete"
                      icon-only
                      :tooltip="t('chat.clearChat')"
                      @click="clearConversation" />
                  </template>
                </f7-list-item>
                <f7-list-item :title="t('chat.showGenericToolVisualisation')">
                  <template #after>
                    <f7-toggle v-model:checked="assistShowGenericToolVisualisation" />
                  </template>
                </f7-list-item>
                <f7-list-item group-title :title="t('chat.llmTools')" />
                <f7-list-item
                  v-for="tool in llmTools"
                  :key="tool.id"
                  checkbox
                  :title="tool.label || tool.id"
                  :subtitle="tool.description"
                  :checked="(assistSelectedLlmTools ?? []).includes(tool.id)"
                  @change="toggleTool(tool.id)" />
              </f7-list>
            </f7-popover>
          </f7-link>
          <f7-link
            id="chat-send-button"
            :class="{ disabled: !messageText.trim() || busy }"
            icon-size="22"
            icon-ios="f7:arrow_up_circle_fill"
            icon-aurora="f7:arrow_up_circle_fill"
            icon-md="material:send"
            @click="sendMessage" />
        </template>
      </f7-messagebar>
    </template>
  </div>
</template>

<style lang="stylus" scoped>
.chat-core-wrapper
  display flex
  flex-direction column
  flex 1
  min-height 0

  /* Loading indicator style**/
  .chat-loading-container
    display flex
    flex-direction column
    justify-content center
    align-items center
    flex 1

  /* Welcome Screen */
  .welcome-container
    display flex
    flex-direction column
    align-items center
    justify-content center
    padding 24px
    max-width 600px
    margin 0 auto
    box-sizing border-box
    flex 1

  /* Chat Messages */
  .chat-messagebar
    position relative
    box-sizing border-box
    :deep(textarea)
      overflow-y hidden !important
    .link
      height var(--f7-messagebar-height)
      padding 8px
      display flex
      flex-direction column
      justify-content flex-center
      align-items center
      flex 0 0 auto
      width 32px
      min-width 32px
      box-sizing border-box
      &:not(:last-child)
        margin-right 6px
      .icon
        width 22px
        height 22px

  .chat-messages-container
    display flex
    flex-direction column
    flex 1
    min-height 0

  .chat-messages-list
    flex 1
    flex-direction column-reverse
    overflow-y scroll

    .message
      margin-top 0
      margin-bottom var(--f7-message-margin)
      &:last-child
        margin-top var(--f7-message-margin)

  /* System Tool Messages */
  :deep(.system-message)
    display flex
    align-items flex-start
    gap 10px
    margin 0 16px
    padding 10px 14px
    border-radius 8px
    font-size 13px
    font-family monospace
    border 1px solid var(--f7-list-border-color)
    background-color var(--f7-block-strong-bg-color, rgba(0,0,0,0.02))
    box-shadow 0 1px 3px rgba(0,0,0,0.02)

    &.tool-call
      border-left 3px solid var(--f7-theme-color)
      color var(--f7-text-color)
      .icon
        color var(--f7-theme-color)

    &.tool-return
      margin-top calc(0.5 * var(--f7-message-margin))
      margin-bottom var(--f7-message-margin)
      border-left 3px solid var(--f7-color-green, #4cd964)
      color var(--f7-text-color)
      .icon
        color var(--f7-color-green, #4cd964)

    .system-details
      display flex
      flex-direction column
      gap 2px

    .system-label
      font-weight 700
      text-transform uppercase
      font-size 10px
      letter-spacing 0.5px
      opacity 0.65

    .system-content
      word-break break-all
      opacity 0.9
      line-height 1.4
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { onKeyStroke } from '@vueuse/core'
import { f7 } from 'framework7-vue'
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'

import * as api from '@/api'
import { ApiError } from '@/js/hey-api.ts'
import sse, { type SSEConnection } from '@/js/openhab/sse'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore.ts'
import { useStatesStore } from '@/js/stores/useStatesStore.ts'

import { showToast, showConfirmDialog } from '@/js/dialog-promises'
import { loadLocaleMessages } from '@/js/i18n'

import ChatToolCall from '@/components/chat/chat-tool-call.vue'
import ChatToolWidget from '@/components/chat/chat-tool-widget.vue'
import ChatToolReturn from '@/components/chat/chat-tool-return.vue'
import ChatWelcome from '@/components/chat/chat-welcome.vue'
import { chatMessageHtml } from '@/components/chat/chat-message-html'

const uiOptionsStore = useUIOptionsStore()

// Props
const props = defineProps<{
  conversationId: string
  /** The signed-in user, or undefined for visitors without credentials. */
  userName?: string
}>()

// Composables
const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
loadLocaleMessages('chat', mergeLocaleMessage)

// State
const loading = ref(false)
const busy = ref(false)
const messages = ref<api.Message[]>([])
const messageText = ref('')
const settingsOpened = ref(false)
const llmTools = ref<api.LlmTool[]>([])
const { assistSelectedLlmTools, assistShowGenericToolVisualisation } = storeToRefs(uiOptionsStore)

let sseConnection: SSEConnection | null = null
let loadCalls = 0

// Computed
const suggestions = computed(() => [
  { text: t('chat.suggestion1'), icon: 'lightbulb_fill', color: 'orange' },
  { text: t('chat.suggestion2'), icon: 'thermometer', color: 'blue' },
  { text: t('chat.suggestion3'), icon: 'lightbulb_slash_fill', color: 'red' },
  { text: t('chat.suggestion4'), icon: 'sun_max_fill', color: 'yellow' }
])

// A signed-in user names themselves as the owner, so a request sent without credentials, as during a token refresh, is
// refused instead of going to the visitors' conversations. Visitors name none, as the server may know them as a user,
// for example with Basic authentication.
const owner = computed(() => (props.userName === undefined ? undefined : `user:${props.userName}`))

// Refs
const messagesListRef = useTemplateRef<any>('messagesList')
const textareaRef = useTemplateRef<any>('messagebar')

// Lifecycle
onMounted(async () => {
  await Promise.all([loadConversation(), loadLlmTools()])
  startSSE()
  useStatesStore().startTrackingStates()

  if (f7.device.desktop) {
    await nextTick()
    if (textareaRef.value) {
      if (typeof (textareaRef.value as any).focus === 'function') {
        ;(textareaRef.value as any).focus()
      } else if (textareaRef.value.$el?.querySelector) {
        const textarea = textareaRef.value.$el.querySelector('textarea')
        textarea?.focus()
      }
    }
  }
})

onKeyStroke(
  'Enter',
  (event) => {
    if (!event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  },
  { target: textareaRef }
)

onBeforeUnmount(() => {
  stopSSE()
  useStatesStore().stopTrackingStates()
})

// Watch conversationId changes
watch(
  () => props.conversationId,
  () => {
    messages.value = []
    void loadConversation()
    startSSE()
  }
)

function handleSSEMessage(payload: { messageId: number; role: string; text: string }) {
  const { messageId, role, text } = payload
  const validRoles: api.Message['role'][] = ['USER', 'OPENHAB', 'THINKING', 'TOOL_CALL', 'TOOL_RETURN']
  if (!validRoles.includes(role as any)) {
    console.warn('Received message with unknown role:', role)
    return
  }

  const typedRole = role as api.Message['role']

  // Update the existing message if the id already exists
  const existingIndex = messages.value.findIndex((m) => m.id === messageId)
  if (existingIndex !== -1) {
    // Update existing message
    messages.value[existingIndex].content = text
    messages.value[existingIndex].role = typedRole
    nextTick(() => scrollToBottom())
    return
  }

  // Otherwise, append the new message
  messages.value = [
    {
      id: messageId,
      role: typedRole,
      content: text
    },
    ...messages.value
  ]

  nextTick(() => scrollToBottom())
}

/**
 * Conversations of different owners can have the same id, and then their events share a topic, so only events of the
 * signed-in user's conversation, or of the visitors' if no one is signed in, belong to this chat.
 */
function isOwnConversation(payload: { owner?: string }): boolean {
  return payload.owner === (owner.value ?? 'anonymous')
}

function startSSE() {
  stopSSE()
  if (!props.conversationId) return

  const topic = `openhab/conversations/${props.conversationId}/messageadded`
  const path = `/rest/events?topics=${topic}`

  console.debug(`Connecting to SSE topic: ${topic}`)
  sseConnection = sse.connect(
    path,
    [],
    (event: any) => {
      try {
        console.debug('Received conversation SSE event:', event)
        if (event && event.payload) {
          const payload = JSON.parse(event.payload)
          if (payload && typeof payload.messageId === 'number' && isOwnConversation(payload)) {
            handleSSEMessage({
              messageId: payload.messageId,
              role: payload.role,
              text: payload.text
            })
          }
        }
      } catch (err) {
        console.error('Error handling conversation SSE event:', err)
      }
    },
    () => {
      console.warn('SSE connection error for conversation')
    }
  )
}

function stopSSE() {
  if (sseConnection) {
    console.debug('Closing conversation SSE connection')
    sse.close(sseConnection)
    sseConnection = null
  }
}

/**
 * Open the settings modal.
 */
function openSettings() {
  settingsOpened.value = true
}

/**
 * Load available LLM tools.
 */
async function loadLlmTools() {
  try {
    const list = await api.getLlmTools()
    llmTools.value = list ?? []

    if (assistSelectedLlmTools.value === null) {
      assistSelectedLlmTools.value = list?.map((t) => t.id) ?? []
    }
  } catch (err) {
    console.error('Failed to load LLM tools:', err)
  }
}

/**
 * Load the conversation (message history) as specified by the `conversationId` prop.
 * @param showLoading whether to show the loading spinner instead of the messages until the history arrives
 */
async function loadConversation(showLoading = true) {
  if (!props.conversationId) return
  // Answers can arrive out of order, for example after the id changed, so only the latest call shows its result.
  const call = ++loadCalls
  if (showLoading) loading.value = true
  try {
    const res = await api.getConversationById({ id: props.conversationId, owner: owner.value })
    if (call !== loadCalls) return
    if (res && res.messages) {
      messages.value = res.messages.reverse()
    } else {
      messages.value = []
    }
  } catch (err: any) {
    if (call !== loadCalls) return
    // A 404 error is expected if no messages have been sent to this conversation yet
    if (err instanceof ApiError && err.response.status === 404) {
      messages.value = []
    } else {
      void showToast(t('chat.loadError'))
      console.error('Failed to load conversation:', err)
    }
  } finally {
    if (call === loadCalls) loading.value = false
  }
}

function toggleTool(id: string) {
  if (assistSelectedLlmTools.value === null) assistSelectedLlmTools.value = []
  const idx = assistSelectedLlmTools.value.indexOf(id)
  if (idx >= 0) {
    assistSelectedLlmTools.value.splice(idx, 1)
  } else {
    assistSelectedLlmTools.value.push(id)
  }
}

/**
 * Sends a message to the server for human language interpretation.
 */
async function sendMessage() {
  const text = messageText.value.trim()
  if (!text || busy.value) return

  // Clear input field
  messageText.value = ''

  // Don't add the message to the messages state, we'll immediately receive it through the event bus

  busy.value = true

  // Use selected LLM tools (default all selected)
  const toolsParam = assistSelectedLlmTools.value ?? []

  try {
    await api.interpretTextByDefaultInterpreter(
      {
        body: text,
        conversation: props.conversationId,
        owner: owner.value,
        llmTools: toolsParam
      },
      { parseAs: 'text' }
    )
  } catch (err) {
    void showToast(t('chat.errorMessage'))
    console.error('Failed to send text to interpreter:', err)
  } finally {
    // With Basic authentication the server can see a user where the chat sees a visitor; the chat then ignores the
    // events of this message, so it loads the history once the request returns.
    busy.value = false
    await loadConversation(false)
    await nextTick()
    scrollToBottom()
  }
}

/**
 * Clears the conversation.
 */
async function clearConversation() {
  const confirmed = await showConfirmDialog(t('chat.clearConfirm'), t('chat.clearChat'))
  if (!confirmed) return

  try {
    await api.deleteConversationById({ id: props.conversationId, owner: owner.value })
    messages.value = []
    settingsOpened.value = false
    void showToast(t('chat.clearSuccess'))
  } catch (err) {
    void showToast(t('chat.deleteError'))
    console.error('Failed to clear conversation:', err)
  }
}

/**
 * Sends a message suggestion to the server.
 * @param text
 */
function sendSuggestion(text: string) {
  messageText.value = text
  void sendMessage()
}

/**
 * Scroll the chat messages list to its bottom.
 */
function scrollToBottom() {
  const el = messagesListRef.value?.$el || messagesListRef.value
  if (el) {
    el.scrollTop = el.scrollHeight
  }
}

// Contiguous grouping helpers
type RoleGroup = 'OPENHAB' | 'USER'

function getRoleGroup(role: api.Message['role']): RoleGroup {
  if (role === 'OPENHAB' || role === 'TOOL_CALL' || role === 'TOOL_RETURN') {
    return 'OPENHAB'
  }
  return 'USER'
}

function isFirst(idx: number): boolean {
  if (idx >= messages.value.length - 1) return true
  const roleGroup = getRoleGroup(messages.value[idx].role)
  const prevRoleGroup = getRoleGroup(messages.value[idx + 1].role)
  return roleGroup !== prevRoleGroup
}

function isLast(idx: number): boolean {
  if (idx <= 0) return true
  const roleGroup = getRoleGroup(messages.value[idx].role)
  const nextRoleGroup = getRoleGroup(messages.value[idx - 1].role)
  return roleGroup !== nextRoleGroup
}

function isTail(roleGroup: RoleGroup, idx: number) {
  if (idx <= 0) return true
  const msgIdOfRoleGroups = messages.value.filter((m) => m.role === roleGroup).map((m) => m.id)
  return idx === msgIdOfRoleGroups[msgIdOfRoleGroups.length - 1]
}

function isSpecialToolCall(content?: string): boolean {
  if (!content) return false
  try {
    const parsed = JSON.parse(content)
    return (
      parsed &&
      (parsed.tool === 'item-send-command' || parsed.tool === 'item-get-state') &&
      parsed.params &&
      typeof parsed.params.itemName === 'string'
    )
  } catch (e) {
    // Ignore JSON parsing errors
  }
  return false
}

function isSpecialToolReturn(idx: number): boolean {
  if (idx >= messages.value.length) return false
  const prevMsg = messages.value[idx + 1]
  return prevMsg && prevMsg.role === 'TOOL_CALL' && isSpecialToolCall(prevMsg.content)
}

// Exposes
defineExpose({
  clearConversation,
  openSettings
})
</script>
