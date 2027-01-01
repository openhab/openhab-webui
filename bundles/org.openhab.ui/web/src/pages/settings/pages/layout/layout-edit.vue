<template>
  <f7-page ref="layout-edit-page" @page:afterin="onPageAfterIn" @page:beforeout="onLayoutEditPageBeforeOut" class="layout-editor">
    <f7-navbar v-if="!(previewMode && page.config.hideNavbar) && !fullscreen" no-hairline>
      <oh-nav-content
        :title="!ready ? '' : (createMode ? 'Create layout page' : page.config.label) + dirtyIndicator"
        :editable="isEditable"
        :save-link="`Save${$device.desktop ? ' (Ctrl-S)' : ''}`"
        @save="save()"
        :f7router />
    </f7-navbar>
    <f7-toolbar v-if="!previewMode && !fullscreen" tabbar position="top">
      <f7-link @click="switchTab('design', fromYaml)" :tab-link-active="currentTab === 'design'" tab-link="#design"> Design </f7-link>
      <f7-link @click="switchTab('code', toYaml)" :tab-link-active="currentTab === 'code'" tab-link="#code"> Code </f7-link>
    </f7-toolbar>
    <f7-toolbar v-if="!fullscreen" bottom class="toolbar-details">
      <f7-link
        v-if="$fullscreen.isEnabled"
        class="fullscreen-link"
        icon-f7="rectangle_arrow_up_right_arrow_down_left"
        text="Fullscreen"
        color="theme-alt"
        @click="toggleFullscreen" />
      <div class="display-flex flex-direction-row align-items-center">
        <f7-toggle :checked="previewMode ? true : null" @toggle:change="(value) => togglePreviewMode(value)" />&nbsp;Run mode<span
          v-if="$device.desktop"
          >&nbsp;(Ctrl-R)</span
        >
        <f7-link v-if="!createMode" class="right margin-left padding-right" @click="openPageSettings" text="Settings" icon-f7="gear_alt" />
      </div>
    </f7-toolbar>
    <f7-tabs class="layout-editor-tabs">
      <f7-tab id="design" class="layout-editor-design-tab" :tab-active="currentTab === 'design'">
        <f7-block v-if="!ready" class="text-align-center">
          <f7-preloader />
          <div>Loading...</div>
        </f7-block>
        <not-editable-notice v-if="ready && !isEditable && !previewMode" />
        <f7-block v-if="ready && createMode && !(previewMode || fullscreen)" id="page-settings" class="block-narrow">
          <page-settings :page="page" :createMode="createMode" :f7router />

          <f7-col>
            <group-box title="Choose Page Layout">
              <f7-block class="margin text-align-center">
                Choose a responsive layout or a fixed layout suitable for e.g. wall mounted tablets:
              </f7-block>
              <div class="layout-type-picker-grid text-align-center padding">
                <f7-link
                  @click="setLayoutType('responsive')"
                  :class="{ selected: !page.config.layoutType || page.config.layoutType === 'responsive' }"
                  class="layout-type-picker flex-direction-column elevation-1 elevation-hover-3"
                  style="color: var(--f7-theme-color-text-color)">
                  <f7-icon size="70px" f7="rectangle_grid_2x2" />
                  <div class="margin-bottom">Responsive</div>
                  <f7-block-footer class="margin-top">
                    <small>Use a responsive layout that adapts to the screen size.</small>
                  </f7-block-footer>
                </f7-link>
                <f7-link
                  @click="setLayoutType('fixed', 'grid')"
                  :class="{
                    selected: page.config.layoutType === 'fixed' && (!page.config.fixedType || page.config.fixedType === 'grid')
                  }"
                  class="layout-type-picker flex-direction-column elevation-1 elevation-hover-3"
                  style="color: var(--f7-theme-color-text-color)">
                  <f7-icon size="70px" f7="grid" />
                  <div class="margin-bottom">Fixed Grid</div>
                  <f7-block-footer class="margin-top">
                    <small>Position and resize widgets on a grid with fixed dimensions.</small>
                  </f7-block-footer>
                </f7-link>
                <f7-link
                  @click="setLayoutType('fixed', 'canvas')"
                  :class="{ selected: page.config.layoutType === 'fixed' && page.config.fixedType === 'canvas' }"
                  class="layout-type-picker flex-direction-column elevation-1 elevation-hover-3"
                  style="color: var(--f7-theme-color-text-color)">
                  <f7-icon size="70px" f7="rectangle_3_offgrid" />
                  <div class="margin-bottom">Fixed Canvas</div>
                  <f7-block-footer class="margin-top">
                    <small>Position and resize widgets freely over a fixed background.</small>
                  </f7-block-footer>
                </f7-link>
              </div>
            </group-box>
          </f7-col>

          <f7-col>
            <f7-block class="text-align-center">
              <f7-button color="blue" fill large raised @click="save"> Create &amp; Open Layout Editor </f7-button>
            </f7-block>
            <f7-block-footer class="padding-horizontal bottom-toolbar-margin">
              Additional page and layout settings are available after creation via Settings
              <f7-icon color="theme-alt" f7="gear_alt" /> in the bottom-right corner, next to "Run mode".
            </f7-block-footer>
          </f7-col>
        </f7-block>

        <oh-layout-page
          v-else-if="ready"
          class="layout-page bottom-toolbar-margin"
          :context="context"
          :key="pageKey"
          :style="page.config.style"
          :f7router
          @add-block="addBlock"
          @add-masonry="addMasonry"
          @add-grid-item="addGridItem"
          @add-canvas-item="addCanvasItem" />
      </f7-tab>
      <f7-tab id="code" :tab-active="currentTab === 'code'">
        <editor
          v-if="currentTab === 'code'"
          :style="{ opacity: previewMode ? '0' : '' }"
          class="page-code-editor"
          mode="application/vnd.openhab.uicomponent+yaml?type=layout"
          :value="pageYaml"
          :readOnly="!isEditable"
          @input="onEditorInput"
          @save="save()" />
        <!-- <pre class="yaml-message padding-horizontal" :class="[yamlError === 'OK' ? 'text-color-green' : 'text-color-red']">{{yamlError}}</pre> -->

        <oh-layout-page
          v-if="ready && previewMode"
          class="layout-page"
          :context="context"
          :key="pageKey"
          :style="page.config.style"
          :f7router />
      </f7-tab>
    </f7-tabs>

    <f7-popup
      ref="detailsPopup"
      class="layout-details-popup"
      :close-by-backdrop-click="false"
      :close-on-escape="true"
      :opened="detailsOpened"
      @popup:closed="onPageSettingsClosed">
      <f7-page>
        <f7-navbar>
          <f7-nav-title>Page Settings</f7-nav-title>
          <f7-nav-right>
            <f7-link popup-close>Close</f7-link>
          </f7-nav-right>
        </f7-navbar>

        <page-settings :page="page" :createMode="createMode" :readOnly="!isEditable" :f7router />

        <config-sheet
          title="Layout Page Configuration"
          :parameterGroups="layoutPageDefinition.props.parameterGroups || []"
          :parameters="layoutPageDefinition.props.parameters || []"
          :configuration="page.config"
          :f7router
          :read-only="!isEditable"
          @updated="dirty = true" />
      </f7-page>
    </f7-popup>
  </f7-page>
</template>

<style lang="stylus">
.layout-editor
  .layout-type-picker-grid
    display grid
    grid-template-columns repeat(3, minmax(0, 1fr))
    gap 8px

  .layout-type-picker
    position relative
    width 100%
    min-width 0
    border-radius 10px
    &.selected
      overflow visible
      &::after
        content ''
        position absolute
        top -3px
        left -3px
        right -3px
        bottom -3px
        border-radius inherit
        pointer-events none
        box-shadow 0 0 0 3px var(--f7-theme-color)
  .page-content
    z-index inherit
  .toolbar-details
    .tab-link-highlight
      display none
  .layout-editor-tabs
    --f7-grid-gap 0px
    height calc(100% - var(--f7-toolbar-height))
    .tab
      height 100%
    .layout-editor-design-tab
      .layout-page
        .oh-masonry
          z-index inherit
    .bottom-toolbar-margin
      margin-bottom calc(var(--f7-toolbar-height) + 1rem)
  .code-editor-fit.page-code-editor
    position absolute
    height calc(100% - var(--f7-navbar-height) - 2*var(--f7-toolbar-height))
  .yaml-message
    display block
    position absolute
    top 80%
    white-space pre-wrap
</style>

<script>
import { nextTick, defineAsyncComponent } from 'vue'
import { f7 } from 'framework7-vue'

import PageDesigner from '../pagedesigner-mixin'
import { resolveDefaultProps } from '../defaultProps'
import { toFileYAMLSyntax, fromFileYAMLSyntax } from '@/pages/yaml-file-format'

import OhLayoutPage from '@/components/widgets/layout/oh-layout-page.vue'
import * as SystemWidgets from '@/components/widgets/system'
import * as StandardWidgets from '@/components/widgets/standard'
import * as StandardListWidgets from '@/components/widgets/standard/list'
import * as StandardCellWidgets from '@/components/widgets/standard/cell'
import * as LayoutWidgets from '@/components/widgets/layout'

import PageSettings from '@/components/pagedesigner/page-settings.vue'
import ConfigSheet from '@/components/config/config-sheet.vue'
import { OhLayoutPageDefinition } from '@/assets/definitions/widgets/layout'
import NotEditableNotice from '@/components/util/not-editable-notice.vue'
import ModelPickerPopup from '@/components/model/model-picker-popup.vue'

import itemDefaultStandaloneComponent from '@/components/widgets/standard/default-standalone-item'
import itemDefaultListComponent from '@/components/widgets/standard/list/default-list-item'
import itemDefaultCellComponent from '@/components/widgets/standard/cell/default-cell-item'

import { compareItems } from '@/components/widgets/widget-order'

import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { useComponentsStore } from '@/js/stores/useComponentsStore'
import { useViewArea } from '@/js/composables/useViewArea.ts'
import { useDirty } from '@/pages/useDirty'
import { useTabs } from '@/pages/useTabs'

export default {
  mixins: [PageDesigner],
  components: {
    editor: defineAsyncComponent(() => import('@/components/config/controls/script-editor.vue')),
    OhLayoutPage,
    PageSettings,
    ConfigSheet,
    NotEditableNotice
  },
  props: {
    createMode: Boolean,
    pageCopy: Object,
    uid: String,
    f7router: Object,
    f7route: Object
  },
  setup() {
    useViewArea()
    const { dirty, dirtyIndicator } = useDirty('layout-edit-page')
    const { currentTab, switchTab } = useTabs('design')

    return { dirty, dirtyIndicator, currentTab, switchTab }
  },
  data() {
    return {
      page: {
        uid: 'page_' + f7.utils.id(),
        component: 'oh-layout-page',
        config: {},
        tags: [],
        slots: {
          default: [],
          masonry: [],
          grid: [],
          canvas: []
        }
      },
      addFromModelContext: {},
      detailsOpened: false,
      layoutPageDefinition: OhLayoutPageDefinition(),
      modelPickerAllowMultiple: true,
      modelPickerOpened: false,
      fullscreen: this.$fullscreen.isFullscreen
    }
  },
  created() {
    f7.on('svgOnclickConfigUpdate', this.onSvgOnClickConfigUpdate)
  },
  beforeUnmount() {
    f7.off('svgOnclickConfigUpdate', this.onSvgOnClickConfigUpdate)
  },
  methods: {
    openPageSettings() {
      if (this.currentTab === 'code' && !this.fromYaml()) return
      this.detailsOpened = true
    },
    onPageSettingsClosed() {
      this.detailsOpened = false
      if (this.currentTab === 'code' && this.isEditable) {
        this.toYaml()
      }
    },
    setLayoutType(layoutType, fixedType) {
      this.page.config.layoutType = layoutType
      if (fixedType) {
        this.page.config.fixedType = fixedType
      } else {
        delete this.page.config.fixedType
      }
    },
    addWidget(component, widgetType, parentContext, slot = 'default') {
      if (!this.isEditable) return
      const isList = component.component.indexOf('oh-list') === 0
      const isCells = component.component.indexOf('oh-grid-cells') === 0
      if (!component.slots) {
        console.warn(
          `slots property is missing on ${component.component}! If adding children fails, add the slots property manually in the code tab:\nslots: {}`
        )
        component.slots = {}
      }
      if (!component.slots[slot]) component.slots[slot] = []
      if (widgetType) {
        component.slots[slot].push({
          component: widgetType,
          config: {},
          slots: { default: [] }
        })
        this.forceUpdate()
      } else {
        let actions
        const doAddWidget = (choice) => {
          const addDefaultSlot = choice.startsWith('oh-list-') || choice.startsWith('oh-swiper-')
          const newComponent = {
            component: choice,
            config: {}
          }
          if (addDefaultSlot) {
            newComponent.slots = { default: [] }
          }
          component.slots[slot].push(newComponent)
          nextTick(() => actions.destroy())
          this.forceUpdate()
        }
        const addFromModel = () => {
          this.addFromModelContext = { component, slot, isList, isCells }
          this.modelPickerAllowMultiple = component.component !== 'oh-grid-col'
          const popup = {
            component: ModelPickerPopup
          }

          this.f7router.navigate(
            {
              url: 'pick-from-model',
              route: {
                path: 'pick-from-model',
                options: {
                  browserHistory: false
                },
                popup
              }
            },
            {
              props: {
                multiple: this.modelPickerAllowMultiple,
                popupTitle: 'Add from Model'
              }
            }
          )

          f7.once('itemsPicked', this.doAddFromModel)
          f7.once('modelPickerClosed', () => {
            f7.off('itemsPicked', this.doAddFromModel)
          })

          nextTick(() => actions.destroy())
        }
        const stdWidgets = isList ? StandardListWidgets : isCells ? StandardCellWidgets : StandardWidgets
        const standardWidgetOptions = Object.keys(stdWidgets)
          .filter((k) => !stdWidgets[k].widget().hidden)
          .map((k) => {
            return {
              text: stdWidgets[k].widget().label,
              color: 'theme-alt',
              onClick: () => doAddWidget(stdWidgets[k].widget().name)
            }
          })
        const customWidgetOptions = useComponentsStore()
          .widgets()
          .map((w) => {
            return {
              text: w.uid,
              color: 'theme-alt',
              onClick: () => doAddWidget('widget:' + w.uid)
            }
          })
          .sort((a, b) => a.text.localeCompare(b.text))
        actions = f7.actions.create({
          buttons: [
            [
              {
                label: true,
                text: isList ? 'Standard Library (List)' : isCells ? 'Standard Library (Cells)' : 'Standard Library'
              },
              ...standardWidgetOptions
            ],
            [{ label: true, text: 'Personal Widgets' }, ...customWidgetOptions],
            [
              {
                color: 'theme-alt',
                text: 'Add from Model...',
                onClick: addFromModel
              }
            ],
            [{ color: 'red', text: 'Cancel', close: true }]
          ]
        })
        actions.open()
      }
    },
    doAddFromModel(value) {
      const defaultWidgetFn = this.addFromModelContext.isList
        ? itemDefaultListComponent
        : this.addFromModelContext.isCells
          ? itemDefaultCellComponent
          : itemDefaultStandaloneComponent
      const component = this.addFromModelContext.component
      const slot = this.addFromModelContext.slot
      if (Array.isArray(value)) {
        value.sort(compareItems).forEach((i) => {
          component.slots[slot].push(defaultWidgetFn(i))
        })
      } else {
        component.slots[slot].push(defaultWidgetFn(value))
      }
      this.addFromModelContext = {}
      this.forceUpdate()
    },
    addBlock(component) {
      component.slots.default.push({
        component: 'oh-block',
        config: {},
        slots: { default: [] }
      })
    },
    addMasonry(component) {
      if (!component.slots.masonry || !component.slots.masonry.length) {
        this.page.slots.masonry = [
          {
            component: 'oh-masonry',
            config: {},
            slots: { default: [] }
          }
        ]
      }
    },
    addGridItem(component) {
      component.slots['grid'].push({
        component: 'oh-grid-item',
        config: { x: 5, y: 3, h: 2, w: 2 }
      })
    },
    addCanvasItem(component) {
      component.slots['canvas'].push({
        component: 'oh-canvas-item',
        config: { x: 10, y: 10, h: 50, w: 50 },
        slots: { default: [] }
      })
      this.forceUpdate()
    },
    getWidgetDefinition(componentType) {
      const component = Object.values({
        ...SystemWidgets,
        ...LayoutWidgets,
        ...StandardWidgets,
        ...StandardListWidgets,
        ...StandardCellWidgets
      }).find((w) => w.widget && typeof w.widget === 'function' && w.widget().name === componentType)
      if (!component) return null
      return component.widget()
    },
    toYaml() {
      this.pageYaml = toFileYAMLSyntax('pages', this.page)
    },
    fromYaml() {
      try {
        const updatedPage = fromFileYAMLSyntax('pages', this.pageYaml, this.page.uid)

        if (!updatedPage.slots) {
          // maintain compatibility with older versions of the page schema
          // where blocks, masonry, grid, and canvas were directly on the page object instead of in a slots property
          // so that users can paste older YAML code without having to adjust the structure
          updatedPage.slots = {
            default: updatedPage.blocks || [],
            masonry: updatedPage.masonry || [],
            grid: updatedPage.grid || [],
            canvas: updatedPage.canvas || []
          }
        }

        if (
          updatedPage.config &&
          updatedPage.config.layoutType &&
          updatedPage.config.layoutType === 'fixed' &&
          ((updatedPage.slots && updatedPage.slots.default && updatedPage.slots.default.length) ||
            (updatedPage.slots && updatedPage.slots.masonry && updatedPage.slots.masonry.length))
        ) {
          throw new Error('Using blocks and masonry in fixed layouts is not possible')
        }

        this.page.config = updatedPage.config
        this.page.tags = updatedPage.tags || []
        this.page.props = resolveDefaultProps(updatedPage.props)
        this.page.slots = updatedPage.slots

        this.forceUpdate()
        return true
      } catch (e) {
        f7.dialog.alert(e).open()
        return false
      }
    },
    toggleFullscreen() {
      this.$fullscreen.toggle(document.body, {
        wrap: false,
        callback: (fullscreen) => {
          this.fullscreen = fullscreen
          if (fullscreen) {
            f7.panel.get('left').disableVisibleBreakpoint()
          } else {
            if (!useUIOptionsStore().visibleBreakpointDisabled) {
              f7.panel.get('left').enableVisibleBreakpoint()
            }
          }
          this.forceUpdate()
        }
      })
    },
    onLayoutEditPageBeforeOut() {
      this.onPageBeforeOut()
      this.$refs.detailsPopup.$el.f7Modal.close()
    },
    onSvgOnClickConfigUpdate(event) {
      if (!this.page.config.embeddedSvgActions) {
        this.page.config.embeddedSvgActions = {}
      }
      this.page.config.embeddedSvgActions[event.id] = event.config
    }
  }
}
</script>
