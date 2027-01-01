<template>
  <f7-popup ref="modelPicker" class="modelpicker-popup" close-on-escape @popup:open="onOpen" @popup:close="onClose">
    <f7-page>
      <f7-navbar>
        <f7-nav-left>
          <f7-link icon-ios="f7:arrow_left" icon-md="material:arrow_back" icon-aurora="f7:arrow_left" popup-close />
        </f7-nav-left>
        <f7-nav-title>{{ popupTitle || 'Pick from Model' }}</f7-nav-title>
        <f7-nav-right>
          <f7-link v-if="ready && ((multiple && checkedItems.length > 0) || selectedItem || allowEmpty)" @click="pickItems">
            {{ actionLabel || 'Pick' }}
            <span v-if="multiple && checkedItems.length > 0">&nbsp;{{ checkedItems.length }}</span>
          </f7-link>
        </f7-nav-right>
      </f7-navbar>
      <f7-subnavbar v-show="initSearchbar" :inner="false">
        <f7-searchbar
          v-if="initSearchbar"
          :init="initSearchbar"
          class="model-searchbar"
          search-container=".model-treeview"
          search-item=".treeview-item"
          search-in=".treeview-item-label"
          :disable-button="!theme.aurora" />
        <div class="model-expand-button">
          <f7-button v-if="!expanded" icon-size="24" tooltip="Expand" icon-f7="rectangle_expand_vertical" @click="toggleExpanded()" />
          <f7-button
            v-else
            color="gray"
            icon-size="24"
            tooltip="Collapse"
            icon-f7="rectangle_compress_vertical"
            @click="toggleExpanded()" />
        </div>
      </f7-subnavbar>

      <!-- Toolbar -->
      <f7-toolbar v-if="$f7dim.width >= BREAKPOINTS.XS" bottom class="toolbar-details">
        <f7-link v-if="!multiple" class="left" :class="{ disabled: selectedItem == null }" @click="selectedItem = null"> Clear </f7-link>
        <span v-else />
        <div class="padding-right text-align-right">
          <label class="advanced-label">
            <f7-checkbox v-model:checked="includeNonSemantic" @change="changeNonSemantic" />
            Show non-semantic
          </label>
          <label class="advanced-label">
            <f7-checkbox v-model:checked="includeItemName" />
            Show name</label
          >
          <label class="advanced-label">
            <f7-checkbox v-model:checked="includeItemTags" />
            Show tags</label
          >
        </div>
        <span />
      </f7-toolbar>
      <f7-toolbar v-else bottom class="toolbar-details" style="height: calc(50px + var(--f7-safe-area-bottom))">
        <f7-link v-if="!multiple" :disabled="selectedItem != null ? true : null" class="left" @click="selectedItem = null"> Clear </f7-link>
        <span v-else />
        <div class="padding-left padding-right text-align-center" style="font-size: 12px">
          <div>
            <label class="advanced-label">
              <f7-checkbox v-model:checked="includeNonSemantic" @change="changeNonSemantic" />
              Show non-semantic
            </label>
          </div>
          <div>
            <label class="advanced-label">
              <f7-checkbox v-model:checked="includeItemName" />
              Show name
            </label>
            <label class="advanced-label">
              <f7-checkbox v-model:checked="includeItemTags" />
              Show tags
            </label>
          </div>
        </div>
        <span />
      </f7-toolbar>

      <f7-block v-if="ready" strong class="no-padding">
        <model-treeview
          class="model-picker-treeview"
          :root-nodes="rootNodes"
          :filter-type="filterType"
          :filter-group-type="filterGroupType"
          :exclude-semantic-types="excludeSemanticTypes"
          :includeItemName="includeItemName"
          :includeItemTags="includeItemTags"
          :selected="selectedItem"
          @selected="selectItem"
          @checked="checkItem" />
      </f7-block>
      <f7-block v-else-if="!ready" class="text-align-center">
        <f7-preloader />
        <div>Loading...</div>
      </f7-block>
    </f7-page>
  </f7-popup>
</template>

<script>
import { f7, theme } from 'framework7-vue'
import { nextTick } from 'vue'
import { mapWritableState } from 'pinia'
import { BREAKPOINTS } from '@/js/constants/breakpoints'

import ModelTreeview from '@/components/model/model-treeview.vue'
import ModelMixin from '@/pages/settings/model/model-mixin'

import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { getItemSemanticType } from '@/components/item/item-helpers'

export default {
  mixins: [ModelMixin],
  props: {
    value: [String, Array],
    multiple: Boolean,
    semanticOnly: Boolean,
    groupsOnly: Boolean,
    filterType: [String, Array],
    filterGroupType: [String, Array],
    excludeSemanticTypes: [String, Array],
    editableOnly: Boolean,
    allowEmpty: Boolean,
    popupTitle: String,
    actionLabel: String
  },
  components: {
    ModelTreeview
  },
  emits: ['closed', 'input'],
  setup() {
    return { f7, theme, BREAKPOINTS }
  },
  data() {
    return {
      initSearchbar: false,
      doubleClickStarted: null,
      doubleClickItem: null,
      selectedItem: null,
      checkedItems: []
    }
  },
  computed: {
    rootNodes() {
      let nodes
      if (this.semanticOnly) {
        nodes = [this.rootLocations, this.rootEquipment, !this.groupsOnly ? this.rootPoints : []].flat()
      } else {
        nodes = [
          this.rootLocations,
          this.rootEquipment,
          !this.groupsOnly ? this.rootPoints : [],
          this.rootGroups,
          !this.groupsOnly ? this.rootItems : []
        ].flat()
      }
      return nodes.filter((node) => this.modelNodeMatchesFilter(node))
    },
    ...mapWritableState(useRuntimeStore, {
      expanded: 'modelPickerExpanded',
      expandedTreeviewItems: 'modelPickerExpandedTreeviewItems'
    }),
    ...mapWritableState(useUIOptionsStore, {
      includeItemName: 'modelPickerShowItemName',
      includeItemTags: 'modelPickerShowItemTags',
      includeNonSemantic: 'modelPickerShowNonSemantic'
    })
  },
  methods: {
    modelNodeMatchesFilter(node) {
      const item = node?.item
      if (!item) return false

      if (this.groupsOnly && item.type !== 'Group') return false

      if (this.excludeSemanticTypes?.length) {
        const excludeSemanticTypes = Array.isArray(this.excludeSemanticTypes) ? this.excludeSemanticTypes : [this.excludeSemanticTypes]
        if (excludeSemanticTypes.includes(getItemSemanticType(item) || '')) {
          return false
        }
      }

      if (this.filterType?.length) {
        const filterTypes = Array.isArray(this.filterType) ? this.filterType : [this.filterType]
        const matchesType = filterTypes.some((filter) => {
          if (filter === item.type) return true
          if (filter === item.groupType) return true
          if (filter.split(':', 1)[0] === item.type) return true
          if (!filter.includes(':') && filter === item.type?.split(':', 1)[0]) return true
          return false
        })
        if (!matchesType) return false
      }

      if (this.filterGroupType?.length && item.type === 'Group') {
        const filterGroupTypes = Array.isArray(this.filterGroupType) ? this.filterGroupType : [this.filterGroupType]
        if (!item.groupType) return true
        return filterGroupTypes.some((filter) => {
          if (filter === item.groupType) return true
          if (filter.split(':', 1)[0] === item.groupType) return true
          if (!filter.includes(':') && filter === item.groupType?.split(':', 1)[0]) return true
          return false
        })
      }

      return true
    },
    onOpen() {
      this.selectedItem = null
      this.initSearchbar = false
      this.checkedItems = []
      f7.on('modelPickerSelectionValidated', this.applyValidatedSelection)
      this.load()
    },
    onClose() {
      f7.off('modelPickerSelectionValidated', this.applyValidatedSelection)
      this.ready = false
      this.$emit('closed')
      f7.emit('modelPickerClosed')
    },
    pickItems() {
      let pickedItems
      if (this.multiple) {
        pickedItems = this.checkedItems.map((i) => i.item)
      } else {
        pickedItems = this.selectedItem ? this.selectedItem.item : null
      }
      this.$emit('input', pickedItems)
      f7.emit('itemsPicked', pickedItems)
      this.$refs.modelPicker.$el.f7Modal.close()
    },
    modelItem(item) {
      const modelItem = {
        item,
        opened: false,
        checked: false,
        class: item.metadata && item.metadata.semantics ? item.metadata.semantics.value : '',
        children: {
          locations: [],
          equipment: [],
          points: [],
          groups: [],
          items: []
        }
      }
      // force the selection of the placeholder for a item being created
      if (item.created === false) {
        this.selectItem(modelItem)
      }
      if (this.previousSelection && item.name === this.previousSelection.item.name) {
        this.selectedItem = parent
        this.previousSelection = null
        this.selectItem(modelItem)
      }

      modelItem.checkable = this.multiple && this.modelNodeMatchesFilter(modelItem)
      if (!this.multiple && this.value === item.name) {
        this.selectItem(modelItem)
      } else if (
        this.multiple &&
        Array.isArray(this.value) &&
        this.modelNodeMatchesFilter(modelItem) &&
        this.value.findIndex((i) => (typeof i === 'string' ? i === item.name : i.name === item.name)) >= 0
      ) {
        modelItem.checked = true
        this.checkedItems.push(modelItem)
      }

      return modelItem
    },
    load() {
      this.loadModel().then(() => {
        nextTick(() => {
          this.initSearchbar = true
          this.expandSelected()
        })
      })
    },
    selectItem(item) {
      if (!this.multiple) {
        this.selectedItem = item
        f7.emit('modelPickerSelectionChanged', item.item)
        if (this.doubleClickStarted && this.doubleClickItem === item) {
          this.pickItems()
        } else {
          this.doubleClickStarted = setTimeout(() => {
            this.doubleClickStarted = null
          }, 500)
          this.doubleClickItem = item
        }
      } else if (item.children && item.opened !== undefined) {
        item.opened = !item.opened
      }
    },
    checkItem(item, check) {
      if (check) {
        this.checkedItems.push(item)
      } else {
        this.checkedItems.splice(this.checkedItems.indexOf(item), 1)
      }
      f7.emit(
        'modelPickerSelectionChanged',
        this.checkedItems.map((checkedItem) => checkedItem.item)
      )
    },
    applyValidatedSelection(names) {
      const nameSet = new Set(names)
      this.checkedItems = []
      const visit = (nodes) => {
        nodes.forEach((node) => {
          node.checked = nameSet.has(node.item.name)
          if (node.checked) this.checkedItems.push(node)
          Object.values(node.children || {}).forEach((children) => visit(children))
        })
      }
      visit(this.rootNodes)
    },
    changeNonSemantic() {
      this.rootGroups = []
      this.rootItems = []
      this.load()
    },
    toggleExpanded() {
      this.expanded = !this.expanded
      this.applyExpandedOption()
    }
  }
}
</script>
