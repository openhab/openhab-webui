<template>
  <f7-page ref="pageRef" class="topbar-editor" @page:afterin="onAfterIn">
    <f7-navbar no-hairline>
      <oh-nav-content
        :title="$t('settings.topbar.title') + dirtyIndicator"
        :save-link="`Save${$device.desktop ? ' (Ctrl-S)' : ''}`"
        :disable-save-link="!dirty"
        @save="save()"
        :f7router />
    </f7-navbar>
    <f7-toolbar tabbar position="top">
      <f7-link @click="switchTab('design', fromYaml)" :tab-link-active="currentTab === 'design'" tab-link="#design"> Design </f7-link>
      <f7-link v-if="ready" @click="switchTab('code', toYaml)" :tab-link-active="currentTab === 'code'" tab-link="#code"> Code </f7-link>
    </f7-toolbar>
    <f7-tabs class="topbar-editor-tabs">
      <f7-tab id="design" :tab-active="currentTab === 'design'">
        <f7-block v-if="loadError" class="text-align-center text-color-red">
          {{ $t('settings.topbar.load.error', { error: loadError }) }}
        </f7-block>
        <f7-block v-else-if="!ready" class="text-align-center">
          <f7-preloader />
          <div>{{ $t('settings.topbar.loading') }}</div>
        </f7-block>
        <template v-else>
          <f7-block v-if="siteOff" class="block-narrow no-margin-bottom">
            <p class="topbar-off" role="status">{{ $t('settings.topbar.off') }}</p>
          </f7-block>
          <f7-block class="block-narrow no-margin-bottom">
            <group-box :title="$t('settings.topbar.preview')" :description="$t('settings.topbar.preview.description')">
              <f7-segmented strong class="topbar-preview-width">
                <f7-button :active="!phone" :text="$t('settings.topbar.preview.wide')" @click="phone = false" />
                <f7-button :active="phone" :text="$t('settings.topbar.preview.phone')" @click="phone = true" />
              </f7-segmented>
              <div class="topbar-preview" :class="{ 'topbar-preview-phone': phone }">
                <top-status-bar :preview="draft" inline :phone="phone" :key="'preview-' + phone" />
                <div v-if="!draft.chips.length" class="topbar-preview-empty">{{ $t('settings.topbar.empty') }}</div>
              </div>
              <f7-list>
                <f7-list-input
                  v-for="option in OPTIONS"
                  :key="option.key"
                  type="select"
                  :label="$t(`settings.topbar.${option.key}`)"
                  :info="option.note ? $t(option.note) : undefined"
                  :value="draft[option.key] ?? option.values[0]"
                  @change="(e: Event) => (draft = { ...draft, [option.key]: (e.target as HTMLSelectElement).value })">
                  <option v-for="value in option.values" :key="value" :value="value">
                    {{ $t(`settings.topbar.${option.key}.${value}`) }}
                  </option>
                </f7-list-input>
                <f7-list-item>
                  <span>{{ $t('settings.topbar.show') }}</span>
                  <f7-toggle :checked="!hideTopBar" @toggle:change="(v: boolean) => (hideTopBar = !v)" />
                </f7-list-item>
              </f7-list>
            </group-box>
          </f7-block>

          <f7-block class="block-narrow no-margin-top no-margin-bottom" style="padding-bottom: 10rem">
            <group-box :title="$t('settings.topbar.chips')">
              <template #after-title>
                <f7-button
                  v-if="draft.chips.length > 1"
                  small
                  outline
                  :fill="reordering"
                  :aria-pressed="reordering"
                  color="gray"
                  icon-size="12"
                  icon-ios="material:wrap_text"
                  icon-md="material:wrap_text"
                  icon-aurora="material:wrap_text"
                  style="margin-left: 8px"
                  @click="reordering = !reordering">
                  &nbsp;{{ $t('settings.topbar.reorder') }}
                </f7-button>
              </template>
              <f7-list
                v-if="draft.chips.length"
                media-list
                sortable
                :sortable-enabled="reordering"
                class="topbar-chip-list"
                :key="'list-' + listKey"
                @sortable:sort="reorder">
                <f7-list-item
                  v-for="chip in draft.chips"
                  :key="chip.id"
                  media-item
                  link="#"
                  :title="titleOf(chip)"
                  :subtitle="summaryOf(chip)"
                  :footer="warningOf(chip)"
                  @click="edit(chip)">
                  <template #media>
                    <oh-icon :icon="chipIcon(chip)" :width="28" :height="28" color="gray" />
                  </template>
                </f7-list-item>
              </f7-list>
              <f7-list>
                <f7-list-button color="theme-alt" :title="$t('settings.topbar.add')" @click="addChip" />
                <f7-list-button color="theme-alt" :title="$t('settings.topbar.presets')" @click="choosePreset" />
                <f7-list-button color="red" :title="$t('settings.topbar.reset')" @click="resetToDefaults" />
              </f7-list>
            </group-box>
          </f7-block>
        </template>
      </f7-tab>

      <f7-tab v-if="ready" id="code" :tab-active="currentTab === 'code'">
        <editor
          v-if="currentTab === 'code'"
          class="topbar-code-editor"
          mode="application/yaml"
          :value="yaml"
          @input="onEditorInput"
          @save="saveByKey()" />
        <div v-if="siteOff || yamlError" class="topbar-code-messages">
          <p v-if="siteOff" class="topbar-off" role="status">{{ $t('settings.topbar.off') }}</p>
          <pre v-if="yamlError" class="topbar-yaml-message text-color-red">{{ yamlError }}</pre>
        </div>
      </f7-tab>
    </f7-tabs>

    <f7-popup class="topbar-chip-popup" :opened="!!editing" @popup:closed="editing = null">
      <f7-page v-if="editing">
        <f7-navbar>
          <f7-nav-left>
            <f7-link popup-close icon-ios="f7:arrow_left" icon-md="material:arrow_back" icon-aurora="f7:arrow_left" />
          </f7-nav-left>
          <f7-nav-title>{{ titleOf(editing) }}</f7-nav-title>
          <f7-nav-right>
            <f7-link popup-close>{{ $t('dialogs.done') }}</f7-link>
          </f7-nav-right>
        </f7-navbar>
        <f7-block class="no-margin no-padding">
          <f7-col class="margin-top">
            <config-sheet
              :parameterGroups="chipParameterGroups()"
              :parameters="chipParameters(houseLabel)"
              :configuration="editing"
              :set-empty-array-as-array="true"
              @updated="onChipUpdated" />
          </f7-col>
          <f7-list class="margin-bottom">
            <f7-list-button color="red" :title="$t('settings.topbar.remove')" @click="removeEditing" />
          </f7-list>
        </f7-block>
      </f7-page>
    </f7-popup>
  </f7-page>
</template>

<style lang="stylus">
.topbar-editor
  .topbar-off
    margin 0 16px
    font-weight 600
    color var(--f7-color-orange)
  .topbar-preview-width
    margin 8px 16px
  .topbar-preview
    margin 8px 16px
    padding 10px 12px
    min-height 40px
    border-radius 12px
    background var(--f7-list-strong-bg-color, var(--f7-card-bg-color))
    border 1px solid var(--f7-list-item-border-color)
    display flex
    align-items center
    &.topbar-preview-phone
      max-width 390px
    .topbar-preview-empty
      color var(--f7-list-item-footer-text-color)
      font-size 13px
  .topbar-code-editor.code-editor-fit
    position absolute
    height calc(100% - var(--f7-navbar-height) - var(--f7-toolbar-height))
  .topbar-code-messages
    position absolute
    bottom 8px
    left 16px
    right 16px
    .topbar-off
      margin 0 0 4px
  .topbar-yaml-message
    margin 0
    white-space pre-wrap
    font-size 12px
</style>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { onKeyStroke } from '@vueuse/core'
import { f7 } from 'framework7-vue'
import YAML from 'yaml'
import cloneDeep from 'lodash/cloneDeep'
import debounce from 'lodash/debounce'

import { chipParameterGroups, chipParameters } from '@/assets/definitions/topbar-chip'
import ConfigSheet from '@/components/config/config-sheet.vue'
import TopStatusBar from '@/components/topbar/top-status-bar.vue'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { chipIcon, sourceName } from '@/js/topbar/topbar-resolve'
import {
  componentFromDefinition,
  definitionForSave,
  definitionFromComponent,
  defaultDefinition,
  isAggregate,
  newChip,
  newChipId,
  PRESETS,
  unusableEntries,
  type ChipKind,
  type TopBarChip,
  type TopBarDefinition
} from '@/js/topbar/topbar-config'
import {
  definition as storedDefinition,
  hasStoredDefinition,
  loadDefinition,
  removeDefinition,
  saveDefinition
} from '@/js/topbar/topbar-live'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { useDirty } from '@/pages/useDirty'
import { useTabs } from '@/pages/useTabs'

// --- Constants / Store / Types ---

// the first value of each is the default, which is not stored
const OPTIONS: Array<{ key: 'showTo' | 'showOn' | 'phoneOverflow'; values: string[]; note?: string }> = [
  { key: 'showTo', values: ['users', 'all', 'admins', 'none'], note: 'settings.topbar.showTo.note' },
  { key: 'showOn', values: ['all', 'home'] },
  { key: 'phoneOverflow', values: ['scroll', 'more'] }
]

// what Framework7 puts on a modal while it is open; a toast does not take the page from the user
const OPEN_OVERLAY = '.modal-in:is(.dialog, .popup, .popover, .sheet-modal, .actions-modal)'

const editor = defineAsyncComponent(() => import('@/components/config/controls/script-editor.vue'))
const uiOptions = useUIOptionsStore()

// --- Defines ---

defineProps<{ f7router?: unknown }>()

// --- Composables ---

const { t } = useI18n()
const pageRef = useTemplateRef('pageRef')
const { dirty, dirtyIndicator, setupDirtyWatch } = useDirty(pageRef)
const { currentTab, switchTab } = useTabs('design')

if (f7.device.desktop) {
  onKeyStroke(['s', 'S'], (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault()
      void saveByKey()
    }
  })
}

// --- State ---

const ready = ref(false)
const saving = ref(false)
const loadError = ref('')
const draft = ref<TopBarDefinition>({ chips: [] })
const editing = ref<TopBarChip | null>(null)
const phone = ref(false)
const reordering = ref(false)
const listKey = ref(0)
const yaml = ref('')
const yamlError = ref('')

// --- Computed ---

const hideTopBar = computed({
  get: () => uiOptions.hideTopBar,
  set: (value: boolean) => {
    uiOptions.hideTopBar = value
  }
})

// what the site has saved, not the draft
const siteOff = computed(() => storedDefinition.value?.showTo === 'none')

// --- Lifecycle hooks ---

onMounted(async () => {
  try {
    await loadDefinition(true)
  } catch (e) {
    // the defaults in its place could be saved over the bar that is stored
    loadError.value = String(e)
    return
  }
  draft.value = cloneDeep(storedDefinition.value ?? defaultDefinition())
  setupDirtyWatch(draft)
  ready.value = true
})

onBeforeUnmount(() => applyYaml.cancel())

// the Reorder button is gone with fewer than two chips, and the mode must go with it
watch(
  () => draft.value.chips.length,
  (count) => {
    if (count < 2) reordering.value = false
  }
)

// --- Methods ---

function onAfterIn() {
  // the page can be entered again with the editor closed
  editing.value = null
}

const houseLabel = (id: string): string => t(`topbar.kind.${id}.title`)

function kindLabel(kind: ChipKind): string {
  return kind === 'semantic' ? t('settings.topbar.add.semantic') : t(`settings.topbar.kind.${kind}`)
}

function titleOf(chip: TopBarChip): string {
  if (chip.label) return chip.label
  if (chip.kind === 'semantic' && chip.preset) return houseLabel(chip.preset)
  return sourceName(chip) || (chip.kind === 'expression' ? chip.expression : '') || t('settings.topbar.new')
}

function summaryOf(chip: TopBarChip): string {
  switch (chip.kind) {
    case 'semantic':
      return `${kindLabel('semantic')}${chip.preset ? ': ' + houseLabel(chip.preset) : ''}`
    case 'group': {
      // the bar counts with a way to combine it does not know
      const aggregate = t(`settings.topbar.aggregate.${isAggregate(chip.aggregate) ? chip.aggregate : 'count'}`)
      return `${kindLabel('group')}: ${t('settings.topbar.summary.group', { aggregate, group: chip.group ?? '?' })}`
    }
    case 'expression':
      return `${kindLabel('expression')}: ${chip.expression ?? ''}`
    default:
      return `${kindLabel('item')}: ${chip.item ?? '?'}`
  }
}

const emptyOf = (chip: TopBarChip): boolean =>
  !{ item: chip.item, semantic: chip.preset, group: chip.group, expression: chip.expression }[chip.kind]

function warningOf(chip: TopBarChip): string {
  if (emptyOf(chip)) return t('settings.topbar.warn')
  const { unused, mistyped } = unusableEntries(chip)
  return [
    unused.length ? t('settings.topbar.warn.entries', { entries: unused.join('; ') }) : '',
    mistyped.length ? t('settings.topbar.warn.mistyped', { entries: mistyped.join('; ') }) : ''
  ]
    .filter(Boolean)
    .join(' · ')
}

function edit(chip: TopBarChip) {
  editing.value = chip
}

function onChipUpdated() {
  // the sheet changes the chip in place; a new array makes the preview and the dirty check see it
  draft.value = { ...draft.value, chips: [...draft.value.chips] }
}

function addChip() {
  f7.actions
    .create({
      buttons: [
        [
          { text: t('settings.topbar.add.item'), onClick: () => insert('item') },
          { text: t('settings.topbar.add.semantic'), onClick: () => insert('semantic') },
          { text: t('settings.topbar.add.group'), onClick: () => insert('group') },
          { text: t('settings.topbar.add.expression'), onClick: () => insert('expression') }
        ],
        [{ text: t('dialogs.cancel'), color: 'red' }]
      ]
    })
    .open()
}

function insert(kind: ChipKind) {
  const chip = newChip(kind)
  draft.value = { ...draft.value, chips: [...draft.value.chips, chip] }
  void nextTick(() => edit(draft.value.chips[draft.value.chips.length - 1]))
}

function choosePreset() {
  f7.actions
    .create({
      buttons: [
        PRESETS.map((preset) => ({
          text: t(`settings.topbar.preset.${preset.id}`),
          onClick: () => {
            draft.value = { ...draft.value, chips: [...draft.value.chips, ...preset.chips().map((chip) => ({ ...chip, id: newChipId() }))] }
            listKey.value++
          }
        })),
        [{ text: t('dialogs.cancel'), color: 'red' }]
      ]
    })
    .open()
}

function reorder(ev: { from: number; to: number }) {
  const chips = [...draft.value.chips]
  chips.splice(ev.to, 0, chips.splice(ev.from, 1)[0])
  draft.value = { ...draft.value, chips }
  // the list has already been moved in the page
  void nextTick(() => listKey.value++)
}

function removeEditing() {
  if (!editing.value) return
  const id = editing.value.id
  draft.value = { ...draft.value, chips: draft.value.chips.filter((c) => c.id !== id) }
  editing.value = null
  listKey.value++
}

async function resetToDefaults() {
  if (!(await showConfirmDialog(t('settings.topbar.reset.confirm'), t('settings.topbar.reset')))) return
  try {
    if (hasStoredDefinition.value) await removeDefinition()
    draft.value = defaultDefinition()
    // the dirty check has to see the defaults first, or it keeps the stored bar as its pristine copy
    await nextTick()
    dirty.value = false
    listKey.value++
    void showToast(t('settings.topbar.reset.done'))
  } catch (e) {
    void showToast(t('settings.topbar.save.error', { error: String(e) }))
  }
}

function toYaml(): boolean {
  const component = componentFromDefinition(draft.value)
  yaml.value = YAML.stringify({ component: component.component, config: component.config, slots: component.slots }, { lineWidth: 0 })
  yamlError.value = ''
  return true
}

function parseYaml(text: string): TopBarDefinition | null {
  try {
    const parsed = YAML.parse(text) as {
      config?: Record<string, unknown>
      slots?: { chips?: Array<{ config?: Record<string, unknown> }> }
    } | null
    const chips = parsed?.slots?.chips
    if (!Array.isArray(chips)) throw new Error(t('settings.topbar.yaml.chips'))
    const definition = definitionFromComponent({ config: parsed?.config, slots: { chips: chips as never } })
    // a value of the bar it does not know is dropped, and the default takes its place
    const dropped = OPTIONS.filter(({ key }) => parsed?.config?.[key] !== undefined && definition?.[key] === undefined).map(
      ({ key }) => `${key}: ${String(parsed?.config?.[key])}`
    )
    yamlError.value = dropped.length ? t('settings.topbar.yaml.unknown', { entries: dropped.join('; ') }) : ''
    return definition
  } catch (e) {
    yamlError.value = (e as Error).message
    return null
  }
}

// each keystroke would otherwise change the Items the preview, which stays mounted, asks the server for
const applyYaml = debounce((text: string) => {
  const parsed = parseYaml(text)
  if (parsed) draft.value = parsed
}, 300)

function onEditorInput(text: string) {
  yaml.value = text
  applyYaml(text)
}

function fromYaml(): boolean {
  applyYaml.cancel()
  const parsed = parseYaml(yaml.value)
  if (!parsed) return false
  draft.value = parsed
  listKey.value++
  return true
}

// unlike the Save link, the shortcut is not disabled while nothing changed or something covers the page
async function saveByKey() {
  // an edit in the code tab only reaches the draft, and so the dirty check, after a short wait
  applyYaml.flush()
  await nextTick()
  if (!dirty.value || editing.value || document.querySelector(OPEN_OVERLAY)) return
  await save()
}

async function save() {
  if (!ready.value || saving.value) return
  if (currentTab.value === 'code' && !fromYaml()) return
  const next = definitionForSave(draft.value)
  saving.value = true
  try {
    await saveDefinition(next, componentFromDefinition(next), hasStoredDefinition.value)
    dirty.value = false
    void showToast(t('settings.topbar.saved'))
  } catch (e) {
    void showToast(t('settings.topbar.save.error', { error: String(e) }))
  } finally {
    saving.value = false
  }
}
</script>
