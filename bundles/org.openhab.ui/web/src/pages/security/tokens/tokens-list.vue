<template>
  <f7-page class="tokens-list-page" @page:afterin="loadTokens">
    <f7-navbar>
      <oh-nav-content
        :title="t('tokens.title')"
        back-link="Security"
        back-link-url="/security/"
        :f7router
        :actions="[
          {
            id: 'select',
            label: showCheckboxes ? 'Done' : 'Select',
            icon: { md: 'material:done_all' },
            run: () => toggleCheck()
          }
        ]" />
      <f7-subnavbar v-show="ready" :inner="false">
        <f7-searchbar
          ref="searchbar"
          :custom-search="true"
          :placeholder="t('tokens.filter.user')"
          @searchbar:search="onFilterChange"
          @searchbar:clear="onFilterClear"
          :disable-button="!theme.aurora" />
      </f7-subnavbar>
    </f7-navbar>

    <!-- Contextual toolbar -->
    <f7-toolbar v-if="showCheckboxes" class="contextual-toolbar" :class="{ navbar: theme.md }" bottom-ios bottom-aurora>
      <div v-if="!theme.md && selection.length > 0" class="display-flex justify-content-center" style="width: 100%">
        <f7-link
          color="red"
          class="delete display-flex flex-direction-row"
          icon-ios="f7:trash"
          icon-aurora="f7:trash"
          @click="revokeSelected">
          Revoke
        </f7-link>
      </div>
      <f7-link v-if="theme.md" icon-md="material:close" icon-color="white" @click="toggleCheck()" />
      <div v-if="theme.md" class="title">{{ selection.length }} selected</div>
      <div v-if="theme.md && selection.length > 0" class="right">
        <f7-link icon-md="material:delete" icon-color="white" @click="revokeSelected" />
      </div>
    </f7-toolbar>

    <f7-block class="block-narrow">
      <!-- Skeleton loading -->
      <f7-col v-if="!ready">
        <f7-block-title>&nbsp;Loading...</f7-block-title>
        <f7-list>
          <f7-list-item
            v-for="n in 5"
            :key="n"
            :class="'skeleton-text skeleton-effect-blink'"
            title="token-name"
            subtitle="Created: 2026-08-23 09:07"
            text="Scope: admin" />
        </f7-list>
      </f7-col>

      <f7-col v-show="ready">
        <f7-block-title class="no-margin-top">
          <span>{{ listTitle }}</span>
          <template v-if="showCheckboxes && tokens.length">
            -
            <f7-link @click="selectDeselectAll" :text="allSelected ? 'Deselect all' : 'Select all'" />
          </template>
        </f7-block-title>

        <f7-block v-if="loadFailed" class="text-align-center">
          <f7-button fill @click="loadTokens">{{ $t('dialogs.retry') }}</f7-button>
        </f7-block>

        <f7-block v-else-if="tokens.length === 0" class="text-align-center">
          <p>{{ t('tokens.empty') }}</p>
        </f7-block>

        <f7-list v-show="tokens.length > 0" media-list class="tokens-list">
          <f7-list-item
            v-for="token in tokens"
            :key="tokenKey(token)"
            media-item
            swipeout
            :checkbox="showCheckboxes"
            :checked="isChecked(token) ? true : null"
            prevent-router
            @click.ctrl="ctrlClick($event, token)"
            @click.meta="ctrlClick($event, token)"
            @click.exact="click($event, token)"
            @change="toggleItemCheck(token)"
            :title="token.name"
            :subtitle="t('tokens.sort.created') + ': ' + formatDate(token.createdTime)"
            :text="token.scope ? 'Scope: ' + token.scope : 'Scope: (all)'"
            :after="token.user">
            <template v-if="!showCheckboxes" #media>
              <f7-link
                icon-color="red"
                icon-aurora="f7:minus_circle_filled"
                icon-ios="f7:minus_circle_filled"
                icon-md="material:remove_circle_outline"
                @click="showSwipeout($event)" />
            </template>
            <f7-swipeout-actions right>
              <f7-swipeout-button
                @click="revokeTokenSwipeout($event, token)"
                style="background-color: var(--f7-swipeout-delete-button-bg-color)">
                Revoke
              </f7-swipeout-button>
            </f7-swipeout-actions>
          </f7-list-item>
        </f7-list>

        <f7-block v-if="hasMore" class="text-align-center">
          <f7-button fill @click="loadMore">{{ t('tokens.loadMore') }}</f7-button>
        </f7-block>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<script setup lang="ts">
// --- Constants/Store/Types ---
import { computed, ref } from 'vue'
import type { Router } from 'framework7'
import { f7, theme } from 'framework7-vue'
import { useI18n } from 'vue-i18n'
import { loadLocaleMessages } from '@/js/i18n'
import { client } from '@/api/client.gen'
import { showToast } from '@/js/dialog-promises'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useDebounceFn } from '@vueuse/core'

const PAGE_SIZE = 25

interface AdminTokenDTO {
  user: string
  name: string
  createdTime: string
  scope: string
}

// --- Defines ---
defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
loadLocaleMessages('security', mergeLocaleMessage)

const runtimeStore = useRuntimeStore()

// --- State/Data ---
const ready = ref(false)
const loading = ref(false)
const tokens = ref<AdminTokenDTO[]>([])
const selectedItems = ref<string[]>([])
const showCheckboxes = ref(false)
const filterUser = ref('')
const hasMore = ref(false)
// set when the first page failed to load, a retry is offered instead of Load more
const loadFailed = ref(false)
// set when a reload is asked for while a request is running
let reloadRequested = false

// --- Computed ---
const allSelected = computed(() => {
  return tokens.value.length > 0 && tokens.value.every((tok) => selectedItems.value.includes(tokenKey(tok)))
})

const selection = computed(() => {
  return tokens.value.map(tokenKey).filter((key) => selectedItems.value.includes(key))
})

const listTitle = computed(() => {
  let title = `${tokens.value.length} tokens`
  if (filterUser.value.trim()) {
    title += ` for "${filterUser.value.trim()}"`
  }
  if (selection.value.length > 0) {
    title += `, ${selection.value.length} selected`
  }
  return title
})

// --- Methods ---
function tokenKey(token: AdminTokenDTO): string {
  // user and token names may both contain any separator, JSON keeps the pair unambiguous
  return JSON.stringify([token.user, token.name])
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleString(runtimeStore.locale || 'default')
}

function tokensQuery(pageNumber: number): Record<string, string | number> {
  const query: Record<string, string | number> = {
    orderby: 'createdTime',
    order: 'desc',
    pagelength: PAGE_SIZE,
    page: pageNumber
  }
  if (filterUser.value.trim()) {
    query.user = filterUser.value.trim()
  }
  return query
}

function loadAgainIfRequested() {
  if (reloadRequested) {
    reloadRequested = false
    void loadTokens()
  }
}

async function loadTokens() {
  if (loading.value) {
    // load again with the current filter once the running request is done
    reloadRequested = true
    return
  }
  loading.value = true
  tokens.value = []
  selectedItems.value = []
  hasMore.value = false
  loadFailed.value = false

  try {
    const response = await client.get({ url: '/auth/users/apitokens', query: tokensQuery(0) })
    const data = (response.data as AdminTokenDTO[]) || []
    tokens.value = data
    hasMore.value = data.length === PAGE_SIZE
  } catch (error) {
    console.error('Failed to load tokens:', error)
    loadFailed.value = true
    showToast(t('tokens.load.error'))
  } finally {
    loading.value = false
    ready.value = true
    loadAgainIfRequested()
  }
}

function onFilterChange(event: { query: string }) {
  filterUser.value = event?.query || ''
  debouncedLoad()
}

function onFilterClear() {
  filterUser.value = ''
  loadTokens()
}

const debouncedLoad = useDebounceFn(() => {
  loadTokens()
}, 300)

async function loadMore() {
  if (loading.value) return
  loading.value = true

  try {
    // The server pages by offset. Rows revoked here shift the rest forward, so ask for the page that holds
    // the next unseen row and drop the rows that are already shown.
    const nextPage = Math.floor(tokens.value.length / PAGE_SIZE)
    const response = await client.get({ url: '/auth/users/apitokens', query: tokensQuery(nextPage) })
    const data = (response.data as AdminTokenDTO[]) || []
    // entries can move between pages while the list is open, don't show them twice
    const shown = new Set(tokens.value.map(tokenKey))
    tokens.value = [...tokens.value, ...data.filter((entry) => !shown.has(tokenKey(entry)))]
    hasMore.value = data.length === PAGE_SIZE
  } catch (error) {
    console.error('Failed to load more tokens:', error)
    showToast(t('tokens.load.error'))
  } finally {
    loading.value = false
    loadAgainIfRequested()
  }
}

function toggleCheck() {
  showCheckboxes.value = !showCheckboxes.value
  if (!showCheckboxes.value) {
    selectedItems.value = []
  }
}

function isChecked(token: AdminTokenDTO) {
  return selectedItems.value.includes(tokenKey(token))
}

function selectDeselectAll() {
  if (allSelected.value) {
    selectedItems.value = []
  } else {
    selectedItems.value = tokens.value.map(tokenKey)
  }
}

function click(event: Event, token: AdminTokenDTO) {
  // handled by @change when in checkbox mode
}

function ctrlClick(event: Event, token: AdminTokenDTO) {
  toggleItemCheck(token)
  if (!selectedItems.value.length) showCheckboxes.value = false
}

function toggleItemCheck(token: AdminTokenDTO) {
  if (!showCheckboxes.value) showCheckboxes.value = true
  const key = tokenKey(token)
  if (isChecked(token)) {
    selectedItems.value = selectedItems.value.filter((k) => k !== key)
  } else {
    selectedItems.value = [...selectedItems.value, key]
  }
}

function revokeSelected() {
  f7.dialog.confirm(`Revoke ${selection.value.length} selected token(s)?`, t('tokens.title'), () => {
    doRevokeSelected()
  })
}

function showSwipeout(ev: Event) {
  let swipeoutElement = ev.target as HTMLElement
  ev.cancelBubble = true
  while (swipeoutElement && !swipeoutElement.classList.contains('swipeout')) {
    swipeoutElement = swipeoutElement.parentElement as HTMLElement
  }
  if (swipeoutElement) {
    f7.swipeout.open(swipeoutElement)
  }
}

function removeToken(token: AdminTokenDTO) {
  const key = tokenKey(token)
  tokens.value = tokens.value.filter((entry) => tokenKey(entry) !== key)
  selectedItems.value = selectedItems.value.filter((k) => k !== key)
}

function revokeTokenSwipeout(ev: Event, token: AdminTokenDTO) {
  let swipeoutElement = ev.target as HTMLElement
  ev.cancelBubble = true
  while (swipeoutElement && !swipeoutElement.classList.contains('swipeout')) {
    swipeoutElement = swipeoutElement.parentElement as HTMLElement
  }
  client
    .delete({
      url: '/auth/users/{userId}/apitokens/{tokenName}',
      path: { userId: token.user, tokenName: token.name }
    })
    .then(() => {
      // the list state drops the token once the row is gone, so counts and Select all stay right
      if (swipeoutElement) {
        f7.swipeout.delete(swipeoutElement, () => removeToken(token))
      } else {
        removeToken(token)
      }
      showToast(t('tokens.revoke.success'))
    })
    .catch(() => {
      showToast(t('tokens.revoke.error'))
    })
}

async function doRevokeSelected() {
  const dialog = f7.dialog.progress('Revoking tokens...')
  let failed = 0

  // the list can reload while this runs, so take the selected tokens first
  const targets = tokens.value.filter((entry) => selectedItems.value.includes(tokenKey(entry)))
  for (const token of targets) {
    try {
      await client.delete({
        url: '/auth/users/{userId}/apitokens/{tokenName}',
        path: { userId: token.user, tokenName: token.name }
      })
    } catch {
      failed++
    }
  }

  dialog.close()
  if (failed > 0) {
    showToast(`${failed} token(s) could not be revoked`)
  } else {
    showToast(t('tokens.revoke.success'))
  }
  await loadTokens()
}
</script>
