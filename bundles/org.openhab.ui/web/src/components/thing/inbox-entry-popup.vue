<template>
  <f7-popup
    ref="inboxEntry"
    v-model:opened="entryPopupOpened"
    close-on-escape
    class="inbox-entry-popup"
    @popup:opened="onPopupOpened"
    @popup:closed="onPopupClosed">
    <f7-page v-if="popupEntry">
      <f7-navbar ref="navbar">
        <f7-nav-left>
          <f7-link icon-ios="f7:arrow_left" icon-md="material:arrow_back" icon-aurora="f7:arrow_left" @click="onBackClicked" />
        </f7-nav-left>
        <f7-nav-title>Discovered</f7-nav-title>
        <f7-nav-right>
          <template v-if="device.desktop">
            <f7-link color="green" @click="addPopupEntry(true)">Add &amp; Edit</f7-link>
            <span class="nav-divider" />
            <f7-link bold @click="addPopupEntry(false)">Add</f7-link>
          </template>
          <template v-else>
            <f7-link color="green" icon-f7="text_badge_plus" tooltip="Add & Edit" @click="addPopupEntry(true)" />
            <f7-link bold @click="addPopupEntry(false)">Add</f7-link>
          </template>
        </f7-nav-right>
      </f7-navbar>

      <f7-toolbar bottom>
        <f7-link v-if="popupEntry.flag === 'IGNORED'" color="orange" @click="popupIgnoreEntry">Unignore</f7-link>
        <f7-link v-else color="orange" @click="popupIgnoreEntry">Ignore</f7-link>
        <f7-link @click="popupCopyEntry">Copy</f7-link>
        <f7-link color="red" @click="popupRemoveEntry">Remove</f7-link>
      </f7-toolbar>

      <f7-col>
        <group-box :title="popupThingType.label" :description="popupThingType.description">
          <f7-list class="no-margin" inline-labels no-hairlines-md>
            <f7-list-input
              ref="thingIdInput"
              label="Thing ID"
              type="text"
              :value="popupNewThingId"
              required
              validate
              info="Cannot be changed after creation"
              :error-message="popupThingIdError"
              :pattern="THING_ID_PATTERN"
              @input="popupNewThingId = $event.target.value"
              clear-button />
            <f7-list-input
              label="Label"
              type="text"
              :value="popupLabel"
              required
              validate
              :info="popupLabel.trim() ? '' : 'Label is required'"
              @input="popupLabel = $event.target.value"
              clear-button />
            <f7-list-group v-if="popupEntry.bridgeUID">
              <wrapped-list-output v-if="popupBridgeLabel" label="Bridge" :value="popupBridgeLabel" />
              <wrapped-list-output label="Bridge UID" :value="popupEntry.bridgeUID" />
            </f7-list-group>
          </f7-list>
        </group-box>

        <group-box v-if="popupEntry.properties && Object.keys(popupEntry.properties).length" title="Properties">
          <f7-list class="no-margin" inline-labels no-hairlines-md>
            <f7-list-group>
              <wrapped-list-output
                v-for="(value, key) in popupEntry.properties"
                :key="key"
                :label="key"
                :value="value == null ? '' : String(value)" />
            </f7-list-group>
          </f7-list>
        </group-box>
      </f7-col>
    </f7-page>
  </f7-popup>
</template>

<style lang="stylus" scoped>
.inbox-entry-popup
  .nav-divider
    width 1px
    height 18px
    background var(--f7-list-item-border-color)
    margin 0 8px
</style>

<script lang="ts">
import FileDefinition from '@/pages/settings/file-definition-mixin'
import MovablePopup from '@/pages/settings/movable-popup-mixin'

export default {
  mixins: [FileDefinition, MovablePopup]
}
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, ref, useTemplateRef } from 'vue'
import { f7 } from 'framework7-vue'
import { getDevice, type Router } from 'framework7'
import type { Thing } from '@/api'

import { THING_ID_PATTERN, validateThingUID } from '@/components/thing/thing-helpers'
import WrappedListOutput from '@/components/util/wrapped-list-output.vue'
import api from '@/js/openhab/api'
import { showToast } from '@/js/dialog-promises'

interface InboxApi {
  delete(uri: string, data?: unknown): Promise<unknown>
}

interface InboxEntry {
  thingUID: string
  thingTypeUID: string
  label?: string
  bridgeUID?: string
  flag?: string
  properties?: Record<string, unknown>
}

interface ThingType {
  label?: string
  description?: string
}

// --- Constants ---
const device = getDevice()

// --- Defines ---
const props = withDefaults(
  defineProps<{
    f7router?: Router.Router
    things?: Thing[]
  }>(),
  {
    things: () => []
  }
)

// --- State/Data ---
const entryPopupOpened = ref(false)
const popupEntry = ref<InboxEntry | null>(null)
const popupThingType = ref<ThingType>({})
const popupLabel = ref('')
const popupNewThingId = ref('')
const popupLoadFn = ref<(() => void) | null>(null)

const inboxEntryRef = useTemplateRef('inboxEntry')
const navbarRef = useTemplateRef('navbar')
const thingIdInputRef = useTemplateRef('thingIdInput')
const instance = getCurrentInstance()
const movablePopup = instance?.proxy as
  | {
      initializeMovablePopup: (popupRef: unknown, draggableRef?: unknown) => void
      cleanupMovablePopup: () => void
      copyFileDefinitionToClipboard: (objectType: string, objectIds?: string[] | null) => void
    }
  | undefined

// --- Computed ---
const popupThingIdError = computed(() => {
  if (!popupEntry.value) return ''
  const uidPrefix = popupEntry.value.thingUID.substring(0, popupEntry.value.thingUID.lastIndexOf(':') + 1)
  return validateThingUID(uidPrefix + popupNewThingId.value, popupNewThingId.value, props.things)
})

const popupBridgeLabel = computed(() => {
  if (!popupEntry.value?.bridgeUID) return ''
  return props.things.find((thing) => thing.UID === popupEntry.value?.bridgeUID)?.label || ''
})

// --- Methods ---
function onPopupOpened() {
  if (device.desktop) {
    nextTick(() => {
      movablePopup?.initializeMovablePopup(inboxEntryRef.value, navbarRef.value)

      const input = thingIdInputRef.value?.$el?.querySelector('input')
      if (input) {
        input.focus()
        input.select()
      }
    })
  }
}

function onPopupClosed() {
  movablePopup?.cleanupMovablePopup()
}

async function approveEntry(entry: InboxEntry, label: string, newThingId: string) {
  return api
    .postPlain(`/rest/inbox/${entry.thingUID}/approve${newThingId ? '?newThingId=' + encodeURIComponent(newThingId) : ''}`, label)
    .then((response) => {
      showToast('Entry approved')
      return response
    })
    .catch((err: unknown) => {
      showToast('Error during thing creation: ' + err)
      throw err
    })
}

function ignoreEntry(entry: InboxEntry, loadFn: (() => void) | null) {
  api
    .postPlain(`/rest/inbox/${entry.thingUID}/ignore`, null)
    .then(() => {
      showToast('Entry ignored')
      loadFn?.()
    })
    .catch((err: unknown) => {
      showToast('Error while ignoring entry: ' + err)
      loadFn?.()
    })
}

function unignoreEntry(entry: InboxEntry, loadFn: (() => void) | null) {
  api
    .postPlain(`/rest/inbox/${entry.thingUID}/unignore`, null)
    .then(() => {
      showToast('Entry unignored')
      loadFn?.()
    })
    .catch((err: unknown) => {
      showToast('Error while unignoring entry: ' + err)
      loadFn?.()
    })
}

function removeEntry(entry: InboxEntry, loadFn: (() => void) | null) {
  const inboxApi = api as typeof api & InboxApi
  inboxApi
    .delete('/rest/inbox/' + entry.thingUID)
    .then(() => {
      showToast('Entry removed')
      loadFn?.()
    })
    .catch((err: unknown) => {
      showToast('Error while removing entry: ' + err)
      loadFn?.()
    })
}

function openEntryActions(entry: InboxEntry, loadFn: () => void) {
  popupEntry.value = entry
  popupThingType.value = {}
  popupLabel.value = entry.label || ''
  const lastColonIdx = entry.thingUID.lastIndexOf(':')
  popupNewThingId.value = entry.thingUID.substring(lastColonIdx + 1)
  popupLoadFn.value = loadFn
  entryPopupOpened.value = true
  api
    .get('/rest/thing-types/' + entry.thingTypeUID)
    .then((data) => {
      if (popupEntry.value?.thingUID === entry.thingUID) popupThingType.value = data
    })
    .catch(() => {
      if (popupEntry.value?.thingUID === entry.thingUID) popupThingType.value = {}
    })
}

function closeEntryPopup() {
  entryPopupOpened.value = false
}

function onBackClicked() {
  closeEntryPopup()
}

function addPopupEntry(openAfterAdding: boolean) {
  if (!popupEntry.value || !popupLabel.value.trim() || popupThingIdError.value) return

  const entry = popupEntry.value
  const label = popupLabel.value.trim()
  const newThingId = popupNewThingId.value
  const uidPrefix = entry.thingUID.substring(0, entry.thingUID.lastIndexOf(':') + 1)
  const newThingUID = uidPrefix + newThingId

  approveEntry(entry, label, newThingId)
    .then((response) => {
      closeEntryPopup()
      if (openAfterAdding) {
        let approvedUID = response?.UID || response?.uid || response?.thingUID
        if (typeof response === 'string') {
          try {
            const parsed = JSON.parse(response)
            approvedUID = parsed?.UID || parsed?.uid || parsed?.thingUID
          } catch (_) {
            approvedUID = response
          }
        }
        if (typeof approvedUID !== 'string' || !approvedUID) approvedUID = newThingUID
        props.f7router?.navigate('/settings/things/' + approvedUID, {})
      } else {
        popupLoadFn.value?.()
      }
    })
    .catch(() => {
      popupLoadFn.value?.()
    })
}

function popupCopyEntry() {
  if (!popupEntry.value) return
  movablePopup?.copyFileDefinitionToClipboard('thing', [popupEntry.value.thingUID])
}

function popupIgnoreEntry() {
  if (!popupEntry.value) return
  const entry = popupEntry.value
  const ignored = entry.flag === 'IGNORED'
  closeEntryPopup()
  if (ignored) unignoreEntry(entry, popupLoadFn.value)
  else ignoreEntry(entry, popupLoadFn.value)
}

function popupRemoveEntry() {
  if (!popupEntry.value) return
  const entry = popupEntry.value
  closeEntryPopup()
  f7.dialog.confirm(`Remove ${entry.label} from the Inbox?`, 'Remove Entry', () => {
    removeEntry(entry, popupLoadFn.value)
  })
}

defineExpose({
  openEntryActions,
  closeEntryPopup
})
</script>
