<template>
  <f7-page
    name="notifications"
    class="notifications-page"
    ptr
    @ptr:refresh="onPullRefresh"
    @page:afterin="onPageAfterIn"
    @page:beforeout="onPageBeforeOut">
    <f7-navbar>
      <oh-nav-content :title="t('notifications.title')" :back-link="$t('sidebar.developerTools')" back-link-url="/developer/" :f7router />
      <f7-subnavbar v-show="initSearchbar" :inner="false">
        <oh-searchbar
          v-if="initSearchbar"
          ref="searchbarRef"
          class="searchbar-notifications"
          persist-search-string-key="notifications-search-string"
          :placeholder="t('notifications.search')"
          :haystack-fields="haystackFields"
          :filters-definitions="filtersDefinitions"
          @update:tokenized-search="search.onUpdateTokenizedSearch" />
      </f7-subnavbar>
    </f7-navbar>

    <f7-block v-if="!ready" class="block-narrow">
      <f7-list media-list>
        <f7-list-item
          v-for="n in 6"
          :key="n"
          class="skeleton-text skeleton-effect-blink"
          title="Notification title"
          after="00:00"
          text="The text of the notification that was sent" />
      </f7-list>
    </f7-block>

    <empty-state-placeholder
      v-else-if="unavailable"
      icon="bell_slash"
      :title="t('notifications.unavailable.title')"
      :text="t('notifications.unavailable.text')" />

    <empty-state-placeholder
      v-else-if="!search.filteredList.length"
      icon="bell"
      :title="t('notifications.empty.title')"
      :text="t('notifications.empty.text')" />

    <f7-block v-else class="block-narrow">
      <f7-col>
        <group-box :title="listTitle">
          <f7-list media-list class="notifications-list">
            <f7-list-group v-for="group in groups" :key="group.key">
              <f7-list-item :title="group.label" group-title />
              <f7-list-item
                v-for="n in group.items"
                :key="n.id"
                link=""
                no-chevron
                :class="{ 'not-sent': !n.sent, 'is-hidden': !!n.hiddenAt }"
                @click="open(n)">
                <template #media>
                  <oh-icon :icon="iconOf(n)" height="28" width="28" />
                </template>
                <template #title>
                  <span class="notification-title">{{ n.title || n.message }}</span>
                </template>
                <template #after>
                  <span class="notification-time">{{ formatTime(n.timestamp) }}</span>
                </template>
                <template #text>
                  <div class="notification-body">
                    <div class="notification-text">
                      <div v-if="n.title" class="notification-message">{{ n.message }}</div>
                      <div class="notification-badges">
                        <f7-badge v-if="n.tag" color="gray">{{ n.tag }}</f7-badge>
                        <f7-badge v-if="!n.sent" color="orange">{{ n.reason || t('notifications.notSent') }}</f7-badge>
                        <f7-badge v-if="n.kind === 'user' && n.userId" color="blue">{{
                          t('notifications.toUser', { user: n.userId })
                        }}</f7-badge>
                        <f7-badge v-if="n.kind === 'log'" color="gray">{{ t('notifications.log') }}</f7-badge>
                        <f7-badge v-if="n.hiddenAt" color="gray">{{ t('notifications.hidden') }}</f7-badge>
                      </div>
                    </div>
                    <notification-media v-if="isPicture(n)" :id="n.id" :alt="n.title || n.message" @open="open(n)" />
                  </div>
                </template>
              </f7-list-item>
            </f7-list-group>
          </f7-list>
        </group-box>
        <p v-if="search.filteredList.length > renderLimit" class="text-align-center">
          <f7-button outline round class="display-inline-block" @click="renderLimit += PAGE_SIZE">{{
            t('notifications.showMore')
          }}</f7-button>
        </p>
        <f7-block-footer class="text-align-center">
          {{
            t('notifications.footer', {
              count: summary.stored,
              size: formatSize(summary.mediaBytes),
              days: summary.days,
              mediaDays: summary.mediaDays
            })
          }}
        </f7-block-footer>
      </f7-col>
    </f7-block>

    <f7-popup v-model:opened="detailOpened" class="notification-detail-popup" swipe-to-close @popup:closed="selected = null">
      <f7-page v-if="selected">
        <f7-navbar :title="selected.title || t('notifications.title')">
          <f7-nav-right>
            <f7-link popup-close icon-ios="f7:xmark" icon-aurora="f7:xmark" icon-md="material:close" />
          </f7-nav-right>
        </f7-navbar>
        <f7-block>
          <notification-media v-if="isPicture(selected)" :id="selected.id" :alt="selected.title || selected.message" full />
          <p class="notification-detail-message">{{ selected.message }}</p>
        </f7-block>
        <f7-list>
          <f7-list-item :title="t('notifications.details.time')" :after="formatDateTime(selected.timestamp)" />
          <f7-list-item v-if="selected.tag" :title="t('notifications.details.tag')" :after="selected.tag" />
          <f7-list-item
            v-if="selected.kind === 'user' && selected.userId"
            :title="t('notifications.details.recipient')"
            :after="selected.userId" />
          <f7-list-item
            v-if="!selected.sent"
            :title="t('notifications.details.reason')"
            :after="selected.reason || t('notifications.notSent')" />
          <f7-list-item v-if="selected.hiddenAt" :title="t('notifications.details.hidden')" :after="formatDateTime(selected.hiddenAt)" />
          <f7-list-item v-if="selected.referenceId" :title="t('notifications.details.reference')" :after="selected.referenceId" />
          <f7-list-item v-if="selected.onClickAction" :title="t('notifications.details.onClick')" :after="selected.onClickAction" />
          <f7-list-item
            v-if="selected.actionButtons?.length"
            :title="t('notifications.details.buttons')"
            :after="selected.actionButtons.join(', ')" />
          <f7-list-item v-if="selected.mediaUrl" :title="t('notifications.details.media')" :after="mediaLine(selected)" />
        </f7-list>
        <f7-block>
          <f7-button color="red" outline @click="remove(selected)">{{ t('notifications.delete') }}</f7-button>
        </f7-block>
      </f7-page>
    </f7-popup>
  </f7-page>
</template>

<style lang="stylus">
.notifications-page
  .notifications-list
    // an unknown icon name is drawn as text or as several icons, do not let it cover the title
    .item-media
      width 28px
      overflow hidden
    .item-title
      white-space normal
    .item-text
      -webkit-line-clamp unset
      max-height none
      display block
  .notification-title
    font-weight 600
  .notification-time
    font-size 12px
    font-variant-numeric tabular-nums
  .notification-body
    display flex
    gap 10px
    align-items flex-start
    margin-top 2px
  .notification-text
    flex 1
    min-width 0
  .notification-message
    white-space pre-line
  .notification-badges
    display flex
    flex-wrap wrap
    gap 4px
    margin-top 4px
    &:empty
      display none
  .not-sent .notification-title
    opacity 0.65
  .is-hidden .notification-title
    text-decoration line-through
.notification-detail-popup
  .notification-detail-message
    white-space pre-line
  .item-after
    white-space normal
    text-align right
    max-width 65%
</style>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useTemplateRef } from 'vue'
import { f7 } from 'framework7-vue'
import { type Router } from 'framework7'
import { useI18n } from 'vue-i18n'

import api from '@/js/openhab/api'
import { loadLocaleMessages } from '@/js/i18n'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useSearch } from '@/components/useSearch'
import type { FilterDefinition } from '@/components/search-helpers'
import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'
import OhSearchbar from '@/pages/oh-searchbar.vue'
import NotificationMedia from './notification-media.vue'
import { forgetMedia } from './media-cache'

defineProps<{ f7router?: Router.Router }>()

interface NotificationEntry {
  id: string
  timestamp: number
  kind: string
  userId?: string
  message: string
  title?: string
  icon?: string
  tag?: string
  referenceId?: string
  onClickAction?: string
  mediaUrl?: string
  actionButtons?: string[]
  sent: boolean
  reason?: string
  mediaStatus: string
  mediaType?: string
  mediaSize?: number
  mediaError?: string
  hiddenAt?: number
}

interface HistoryResponse {
  total: number
  items: NotificationEntry[]
  stored: number
  mediaBytes: number
  days: number
  mediaDays: number
}

const PAGE_SIZE = 200
const MAX_ENTRIES = 10000
const REFRESH_MS = 30000
const DAY_MS = 24 * 3600 * 1000

const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
let messagesLoaded = false
const runtimeStore = useRuntimeStore()

const searchbarRef = useTemplateRef<InstanceType<typeof OhSearchbar>>('searchbarRef')
const ready = ref(false)
const loading = ref(false)
const unavailable = ref(false)
const initSearchbar = ref(false)
const notifications = ref<NotificationEntry[]>([])
const summary = reactive({ stored: 0, mediaBytes: 0, days: 0, mediaDays: 0 })
const renderLimit = ref(PAGE_SIZE)
const selected = ref<NotificationEntry | null>(null)
const detailOpened = ref(false)
let refreshTimer: ReturnType<typeof setInterval> | null = null

const locale = computed(() => runtimeStore.locale || undefined)

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function periodsOf(n: NotificationEntry): string[] {
  const now = Date.now()
  const result: string[] = []
  if (n.timestamp >= startOfDay(new Date())) result.push(t('notifications.filter.period.today'))
  if (n.timestamp >= now - 7 * DAY_MS) result.push(t('notifications.filter.period.week'))
  if (n.timestamp >= now - 30 * DAY_MS) result.push(t('notifications.filter.period.month'))
  return result
}

function statusOf(n: NotificationEntry): string[] {
  const result = [n.sent ? t('notifications.filter.status.sent') : t('notifications.filter.status.notSent')]
  if (n.hiddenAt) result.push(t('notifications.filter.status.hidden'))
  return result
}

function recipientOf(n: NotificationEntry): string {
  if (n.kind === 'log') return t('notifications.filter.recipient.log')
  if (n.kind === 'user' && n.userId) return n.userId
  return t('notifications.filter.recipient.everyone')
}

// Labels and option lists are read when the search bar is shown, which is after the messages are loaded
const filtersDefinitions: Record<string, FilterDefinition> = {
  title: { label: '', path: 'title', advanced: true },
  message: { label: '', path: 'message', advanced: true },
  period: {
    label: '',
    options: () => [t('notifications.filter.period.today'), t('notifications.filter.period.week'), t('notifications.filter.period.month')],
    singleSelect: true,
    getFn: (n) => periodsOf(n as NotificationEntry)
  },
  tag: { label: '', path: 'tag' },
  status: {
    label: '',
    options: () => [
      t('notifications.filter.status.sent'),
      t('notifications.filter.status.notSent'),
      t('notifications.filter.status.hidden')
    ],
    getFn: (n) => statusOf(n as NotificationEntry)
  },
  attachment: {
    label: '',
    options: () => [t('notifications.filter.attachment.with'), t('notifications.filter.attachment.without')],
    singleSelect: true,
    getFn: (n) =>
      (n as NotificationEntry).mediaStatus === 'stored'
        ? t('notifications.filter.attachment.with')
        : t('notifications.filter.attachment.without')
  },
  recipient: { label: '', getFn: (n) => recipientOf(n as NotificationEntry) }
}

async function loadMessages() {
  if (messagesLoaded) return
  await loadLocaleMessages('notifications', mergeLocaleMessage)
  for (const [key, filter] of Object.entries(filtersDefinitions)) filter.label = t('notifications.filter.' + key)
  messagesLoaded = true
}
const haystackFields = ['title', 'message', 'tag']

const search = reactive(useSearch(notifications, { filtersDefinitions, haystackFields, uidField: 'id' }))
filtersDefinitions.tag!.options = () => search.getFuseValuesForField('tag')
filtersDefinitions.recipient!.options = () => search.getFuseValuesForField('recipient')

const listTitle = computed(() =>
  search.isFiltered
    ? t('notifications.countFiltered', { count: search.filteredList.length, total: notifications.value.length })
    : t('notifications.count', { count: notifications.value.length })
)

const groups = computed(() => {
  const result: { key: string; label: string; items: NotificationEntry[] }[] = []
  for (const n of search.filteredList.slice(0, renderLimit.value)) {
    const d = new Date(n.timestamp)
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    let group = result[result.length - 1]
    if (!group || group.key !== key) {
      group = { key, label: dayLabel(d), items: [] }
      result.push(group)
    }
    group.items.push(n)
  }
  return result
})

function dayLabel(d: Date): string {
  const today = startOfDay(new Date())
  const day = startOfDay(d)
  if (day === today) return t('notifications.today')
  if (day === today - DAY_MS) return t('notifications.yesterday')
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString(locale.value, { weekday: 'long', day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' })
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString(locale.value, { hour: '2-digit', minute: '2-digit' })
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(locale.value, { dateStyle: 'medium', timeStyle: 'medium' })
}

function formatSize(bytes: number): string {
  const units = ['B', 'kB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  return `${value.toLocaleString(locale.value, { maximumFractionDigits: unit > 1 ? 1 : 0 })} ${units[unit]}`
}

function iconOf(n: NotificationEntry): string {
  return n.icon && n.icon !== 'none' ? n.icon : 'f7:bell_fill'
}

// the server only serves these as pictures, anything else as a download
const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']

function isPicture(n: NotificationEntry) {
  return n.mediaStatus === 'stored' && PICTURE_TYPES.includes(n.mediaType ?? '')
}

function mediaLine(n: NotificationEntry): string {
  const source = n.mediaUrl ?? ''
  switch (n.mediaStatus) {
    case 'stored':
      return `${source} (${formatSize(n.mediaSize ?? 0)})`
    case 'expired':
      return `${source}: ${t('notifications.media.expired')}`
    case 'failed':
      return `${source}: ${t('notifications.media.failed')}${n.mediaError ? ` (${n.mediaError})` : ''}`
    case 'pending':
      return `${source}: ${t('notifications.media.pending')}`
    default:
      return source
  }
}

async function load() {
  if (loading.value) return
  loading.value = true
  try {
    await loadMessages()
    if (!runtimeStore.apiEndpoint('notifications')) {
      unavailable.value = true
      return
    }
    const response = (await api.get('/rest/notifications', { limit: MAX_ENTRIES })) as HistoryResponse
    notifications.value = response.items
    summary.stored = response.stored
    summary.mediaBytes = response.mediaBytes
    summary.days = response.days
    summary.mediaDays = response.mediaDays
    unavailable.value = false
    initSearchbar.value = true
  } catch (err: unknown) {
    f7.toast.create({ text: String(err), closeTimeout: 3000 }).open()
  } finally {
    loading.value = false
    ready.value = true
  }
}

function onPullRefresh(done: () => void) {
  load().finally(done)
}

function open(n: NotificationEntry) {
  selected.value = n
  detailOpened.value = true
}

function remove(n: NotificationEntry) {
  f7.dialog.confirm(t('notifications.deleteConfirm'), () => {
    api
      ._delete(`/rest/notifications/${encodeURIComponent(n.id)}`, null)
      .then(() => {
        detailOpened.value = false
        forgetMedia(n.id)
        notifications.value = notifications.value.filter((i) => i.id !== n.id)
        summary.stored = Math.max(0, summary.stored - 1)
      })
      .catch((err: unknown) => {
        f7.toast.create({ text: String(err), closeTimeout: 3000 }).open()
      })
  })
}

function startRefresh() {
  stopRefresh()
  refreshTimer = setInterval(() => {
    if (!detailOpened.value && document.visibilityState === 'visible') load()
  }, REFRESH_MS)
}

function stopRefresh() {
  if (refreshTimer) clearInterval(refreshTimer)
  refreshTimer = null
}

async function onPageAfterIn() {
  await load()
  await nextTick()
  startRefresh()
}

function onPageBeforeOut() {
  stopRefresh()
  searchbarRef.value?.persistSearchbarQuery()
}

onBeforeUnmount(stopRefresh)
</script>
