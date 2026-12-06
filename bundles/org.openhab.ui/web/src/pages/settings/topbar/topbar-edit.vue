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
      <f7-link @click="switchTab('code', toYaml)" :tab-link-active="currentTab === 'code'" tab-link="#code"> Code </f7-link>
    </f7-toolbar>
    <f7-tabs class="topbar-editor-tabs">
      <f7-tab id="design" :tab-active="currentTab === 'design'">
        <f7-block v-if="!ready" class="text-align-center">
          <f7-preloader />
          <div>Loading...</div>
        </f7-block>
        <template v-else>
          <f7-block class="block-narrow no-margin-bottom">
            <group-box :title="$t('settings.topbar.preview')" :description="$t('settings.topbar.preview.description')">
              <f7-segmented strong class="topbar-preview-width">
                <f7-button :active="!phone" text="Wide" @click="phone = false" />
                <f7-button :active="phone" text="Phone" @click="phone = true" />
              </f7-segmented>
              <div class="topbar-preview" :class="{ 'topbar-preview-phone': phone }">
                <top-status-bar :preview="draft" inline :phone="phone" :key="'preview-' + phone" />
                <div v-if="!draft.chips.length" class="topbar-preview-empty">{{ $t('settings.topbar.empty') }}</div>
              </div>
              <f7-list>
                <f7-list-input
                  type="select"
                  :label="$t('settings.topbar.showTo')"
                  :value="draft.showTo ?? 'users'"
                  @change="(e: Event) => setShowTo((e.target as HTMLSelectElement).value)">
                  <option value="all">{{ $t('settings.topbar.showTo.all') }}</option>
                  <option value="users">{{ $t('settings.topbar.showTo.users') }}</option>
                  <option value="admins">{{ $t('settings.topbar.showTo.admins') }}</option>
                </f7-list-input>
                <f7-list-input
                  type="select"
                  :label="$t('settings.topbar.showOn')"
                  :value="draft.showOn ?? 'all'"
                  @change="(e: Event) => setShowOn((e.target as HTMLSelectElement).value)">
                  <option value="all">{{ $t('settings.topbar.showOn.all') }}</option>
                  <option value="home">{{ $t('settings.topbar.showOn.home') }}</option>
                </f7-list-input>
                <f7-list-input
                  type="select"
                  :label="$t('settings.topbar.phoneOverflow')"
                  :value="draft.phoneOverflow ?? 'scroll'"
                  @change="(e: Event) => setPhoneOverflow((e.target as HTMLSelectElement).value)">
                  <option value="scroll">{{ $t('settings.topbar.phoneOverflow.scroll') }}</option>
                  <option value="more">{{ $t('settings.topbar.phoneOverflow.more') }}</option>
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
              <f7-list
                v-if="draft.chips.length"
                media-list
                sortable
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
                    <oh-icon :icon="iconOf(chip)" :width="28" :height="28" color="gray" />
                  </template>
                </f7-list-item>
              </f7-list>
              <f7-list>
                <f7-list-button color="theme-alt" :title="$t('settings.topbar.add')" @click="addChip" />
                <f7-list-button color="theme-alt" :title="$t('settings.topbar.presets')" @click="choosePreset" />
                <f7-list-button color="red" :title="$t('settings.topbar.clear')" @click="clearChips" />
                <f7-list-button color="red" :title="$t('settings.topbar.reset')" @click="resetToDefaults" />
              </f7-list>
            </group-box>
          </f7-block>
        </template>
      </f7-tab>

      <f7-tab id="code" :tab-active="currentTab === 'code'">
        <editor
          v-if="currentTab === 'code'"
          class="topbar-code-editor"
          mode="application/yaml"
          :value="yaml"
          @input="onEditorInput"
          @save="save()" />
        <pre v-if="yamlError" class="topbar-yaml-message text-color-red">{{ yamlError }}</pre>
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
            <f7-link popup-close>Done</f7-link>
          </f7-nav-right>
        </f7-navbar>
        <f7-block class="no-margin no-padding">
          <f7-col class="margin-top">
            <config-sheet
              :parameterGroups="chipParameterGroups()"
              :parameters="chipParameters()"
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
  .topbar-preview-width
    margin 8px 16px
  .topbar-preview
    margin 8px 16px
    padding 10px 12px
    min-height 40px
    border-radius 12px
    background var(--f7-list-strong-bg-color, var(--f7-card-bg-color))
    border 1px solid var(--f7-list-item-border-color)
    --top-bar-fade var(--f7-list-strong-bg-color, var(--f7-card-bg-color))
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
  .topbar-yaml-message
    position absolute
    bottom 8px
    left 16px
    right 16px
    margin 0
    white-space pre-wrap
    font-size 12px
</style>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { f7 } from 'framework7-vue'
import YAML from 'yaml'
import cloneDeep from 'lodash/cloneDeep'

import { chipParameterGroups, chipParameters } from '@/assets/definitions/topbar-chip'
import ConfigSheet from '@/components/config/config-sheet.vue'
import TopStatusBar from '@/components/topbar/top-status-bar.vue'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { HOUSE_KINDS } from '@/js/topbar/house-status'
import {
  chipFromConfig,
  componentFromDefinition,
  definitionFromComponent,
  defaultDefinition,
  newChip,
  type Audience,
  type PhoneOverflow,
  type ShowOn,
  PRESETS,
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

defineProps<{ f7router?: unknown }>()

const editor = defineAsyncComponent(() => import('@/components/config/controls/script-editor.vue'))

const { t } = useI18n()
const uiOptions = useUIOptionsStore()
const pageRef = useTemplateRef('pageRef')
const { dirty, dirtyIndicator, setupDirtyWatch } = useDirty(pageRef)
const { currentTab, switchTab } = useTabs('design')

const ready = ref(false)
const draft = ref<TopBarDefinition>({ chips: [] })
const editing = ref<TopBarChip | null>(null)
const phone = ref(false)
const listKey = ref(0)
const yaml = ref('')
const yamlError = ref('')

const hideTopBar = computed({
  get: () => uiOptions.hideTopBar,
  set: (value: boolean) => {
    uiOptions.hideTopBar = value
  }
})

onMounted(async () => {
  await loadDefinition(true)
  draft.value = cloneDeep(storedDefinition.value ?? defaultDefinition())
  setupDirtyWatch(draft)
  ready.value = true
})

function onAfterIn() {
  // the page can be entered again with the editor closed
  editing.value = null
}

const KIND_LABELS: Record<ChipKind, string> = {
  item: 'Item',
  semantic: 'House status',
  group: 'Group',
  expression: 'Expression'
}

function titleOf(chip: TopBarChip): string {
  if (chip.label) return chip.label
  if (chip.kind === 'semantic' && chip.preset) return t(`topbar.kind.${chip.preset}.title`)
  return chip.item || chip.group || chip.expression || t('settings.topbar.new')
}

function summaryOf(chip: TopBarChip): string {
  switch (chip.kind) {
    case 'semantic':
      return `${KIND_LABELS.semantic}${chip.preset ? ': ' + chip.preset : ''}`
    case 'group':
      return `${KIND_LABELS.group}: ${chip.aggregate ?? 'count'} of ${chip.group ?? '?'}`
    case 'expression':
      return `${KIND_LABELS.expression}: ${chip.expression ?? ''}`
    default:
      return `${KIND_LABELS.item}: ${chip.item ?? '?'}`
  }
}

function warningOf(chip: TopBarChip): string {
  if (chip.kind === 'item' && !chip.item) return t('settings.topbar.warn.item')
  if (chip.kind === 'semantic' && !chip.preset) return t('settings.topbar.warn.preset')
  if (chip.kind === 'group' && !chip.group) return t('settings.topbar.warn.group')
  if (chip.kind === 'expression' && !chip.expression) return t('settings.topbar.warn.expression')
  return ''
}

function iconOf(chip: TopBarChip): string {
  if (chip.icon) return chip.icon
  const info = chip.kind === 'semantic' ? HOUSE_KINDS.find((k) => k.id === chip.preset) : undefined
  return info
    ? `f7:${info.icon}`
    : chip.kind === 'expression'
      ? 'f7:function'
      : chip.kind === 'group'
        ? 'f7:square_stack_3d_up'
        : 'f7:circle_fill'
}

function edit(chip: TopBarChip) {
  editing.value = chip
}

function setShowTo(value: string) {
  draft.value = { ...draft.value, showTo: value as Audience }
}

function setShowOn(value: string) {
  draft.value = { ...draft.value, showOn: value as ShowOn }
}

function setPhoneOverflow(value: string) {
  draft.value = { ...draft.value, phoneOverflow: value as PhoneOverflow }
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
          text: preset.label,
          onClick: () => {
            draft.value = { ...draft.value, chips: [...draft.value.chips, ...preset.chips()] }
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
}

function removeEditing() {
  if (!editing.value) return
  const id = editing.value.id
  draft.value = { ...draft.value, chips: draft.value.chips.filter((c) => c.id !== id) }
  editing.value = null
  listKey.value++
}

async function clearChips() {
  if (!(await showConfirmDialog(t('settings.topbar.clear.confirm'), t('settings.topbar.clear')))) return
  draft.value = { ...draft.value, chips: [] }
  listKey.value++
}

async function resetToDefaults() {
  if (!(await showConfirmDialog(t('settings.topbar.reset.confirm'), t('settings.topbar.reset')))) return
  try {
    if (hasStoredDefinition.value) await removeDefinition()
    draft.value = defaultDefinition()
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
    if (!Array.isArray(chips)) throw new Error('slots.chips must be a list of TopBarChip components')
    yamlError.value = ''
    return definitionFromComponent({ config: parsed?.config, slots: { chips: chips as never } })
  } catch (e) {
    yamlError.value = (e as Error).message
    return null
  }
}

function onEditorInput(text: string) {
  yaml.value = text
  const parsed = parseYaml(text)
  if (parsed) draft.value = parsed
}

function fromYaml(): boolean {
  const parsed = parseYaml(yaml.value)
  if (!parsed) return false
  draft.value = parsed
  listKey.value++
  return true
}

async function save() {
  if (currentTab.value === 'code' && !fromYaml()) return
  const next: TopBarDefinition = {
    showTo: draft.value.showTo,
    showOn: draft.value.showOn,
    phoneOverflow: draft.value.phoneOverflow,
    chips: draft.value.chips.map((c, i) => chipFromConfig(c, i))
  }
  try {
    await saveDefinition(next, componentFromDefinition(next), hasStoredDefinition.value)
    dirty.value = false
    void showToast(t('settings.topbar.saved'))
  } catch (e) {
    void showToast(t('settings.topbar.save.error', { error: String(e) }))
  }
}
</script>
