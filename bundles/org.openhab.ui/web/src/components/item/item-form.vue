<template>
  <group-box v-if="item" class="item-form no-padding" title="Item Details">
    <f7-list inline-labels no-hairlines-md>
      <f7-list-group>
        <f7-list-input
          v-if="createMode"
          label="Name"
          type="text"
          placeholder="A unique identifier for the Item."
          :value="item.name"
          info="Required. Note: cannot be changed after the creation"
          required
          :error-message="nameErrorMessage"
          :error-message-force="!!nameErrorMessage"
          input-id="input"
          @input="item.name = $event.target.value"
          clear-button>
          <template #inner>
            <f7-link
              v-if="nameErrorMessage && !nameErrorMessage.includes('exists') && item.name.trim()"
              icon-f7="hammer_fill"
              style="margin-top: 4px; margin-left: 4px; margin-bottom: auto"
              tooltip="Fix ID"
              @click="$oh.utils.normalizeInput('#input')" />
          </template>
        </f7-list-input>
        <wrapped-list-output v-else label="Name" :value="item.name" clipboard />
        <f7-list-input
          v-if="editable"
          label="Label"
          type="text"
          placeholder="Item label for display purposes"
          :value="item.label"
          @input="updateLabel"
          clear-button />
        <wrapped-list-output v-else label="Label" :value="item.label" />
      </f7-list-group>
      <f7-list-group v-if="!hideType" v-show="itemType">
        <!-- Type -->
        <f7-list-item
          title="Type"
          class="aligned-smart-select"
          :disabled="!editable ? true : null"
          :key="'type-' + itemType"
          smart-select
          :smart-select-params="{ searchbar: true, openIn: 'popup', closeOnSelect: true }">
          <select name="select-type" @change="itemType = $event.target.value">
            <option v-for="t in types.ItemTypes" :key="t" :value="t" :selected="t === itemType ? true : null">
              {{ t }}
            </option>
          </select>
        </f7-list-item>
        <!-- Dimensions -->
        <f7-list-item
          v-if="dimensions.length && itemType === 'Number'"
          title="Dimension"
          class="aligned-smart-select"
          :disabled="!editable ? true : null"
          :key="'dimension-' + itemDimension"
          smart-select
          :smart-select-params="{ searchbar: true, openIn: 'popup', closeOnSelect: true }">
          <select name="select-dimension" @change="itemDimension = $event.target.value">
            <option key="" value="" :selected="itemDimension === '' ? true : null" />
            <option v-for="d in dimensions" :key="d.name" :value="d.name" :selected="d.name === itemDimension ? true : null">
              {{ d.label }}
            </option>
          </select>
        </f7-list-item>
        <!-- (Internal) Unit & State Description -->
        <!-- Use v-show instead of v-if, because otherwise the autocomplete for unit cannot be initialized -->
        <f7-list-input
          v-show="itemDimension && dimensionsReady"
          ref="unit"
          label="Unit"
          type="text"
          :info="
            createMode
              ? 'Type a valid unit for the dimension or select from the proposed units. Used internally, for persistence and external systems. Is independent from state visualization in the UI, which is defined through the state description pattern.'
              : ''
          "
          :disabled="!editable ? true : null"
          :value="itemDimension ? itemUnit : ''"
          @change="itemUnit = $event.target.value" />
        <f7-list-input
          v-show="itemDimension"
          label="State Description Pattern"
          type="text"
          :info="
            createMode
              ? 'Pattern or transformation applied to the state for display purposes. Only saved if you change the pre-filled default value.'
              : 'Pattern can only be changed from the state description metadata page after Item creation!'
          "
          :disabled="!createMode ? true : null"
          :value="stateDescriptionPattern"
          @input="stateDescriptionPattern = $event.target.value"
          :clear-button="createMode" />

        <!-- Group Item Form -->
        <f7-list-group v-if="itemType === 'Group'">
          <group-form ref="groupForm" :item="item" :createMode="createMode" />
        </f7-list-group>
      </f7-list-group>
      <f7-list-group v-if="!hideCategory">
        <f7-list-input
          ref="category"
          label="Icon"
          autocomplete="off"
          type="text"
          placeholder="temperature, firstfloor..."
          :value="itemCategory"
          @input="itemCategory = $event.target.value"
          :disabled="!editable ? true : null"
          :clear-button="editable">
          <template #root-end>
            <div style="margin-left: calc(35% + 14px)">
              <oh-icon
                v-if="itemCategory"
                :icon="itemCategory"
                :state="createMode || itemType === 'Image' ? null : item.state"
                height="32"
                width="32" />
              <oh-icon v-else icon="" height="32" width="32" />
            </div>
          </template>
        </f7-list-input>
      </f7-list-group>
    </f7-list>
  </group-box>

  <group-box title="Item Semantic">
    <semantics-picker v-if="!hideSemantics" :createMode="createMode" :hide-none="forceSemantics" />
  </group-box>
  <!-- <semantics-picker v-if="!hideSemantics" :item="item" :createMode="createMode" :hide-none="forceSemantics" /> -->
  <!-- <f7-list inline-labels> -->
  <!-- <div> -->
  <tag-input title="Non-Semantic Tags" :disabled="!editable ? true : null" :item="item" />
  <!-- </div> -->
  <!-- </f7-list> -->
  <group-box title="Parent Groups">
    <template #after-title>
      <f7-badge>{{ numberOfGroups }}</f7-badge>
    </template>
    <f7-list inline-labels>
      <!-- make it cosmetically similar to the non-semantic tags above -->
      <f7-list-item v-if="numberOfGroups > 0">
        <template #inner>
          <div>
            <f7-chip
              v-for="group in item.groupNames"
              :key="group"
              :text="group"
              :deleteable="editable"
              @delete="deleteGroup"
              media-bg-color="theme-alt"
              style="margin-right: 6px">
              <template #media>
                <f7-icon ios="f7:folder_fill" md="material:folder" aurora="f7:folder_fill" />
              </template>
            </f7-chip>
          </div>
        </template>
      </f7-list-item>
      <f7-list-group>
        <item-picker
          v-if="editable"
          label="Select"
          :value="item.groupNames"
          :items="items"
          @input="updateGroups"
          :multiple="true"
          filterType="Group"
          :filterGroupType="compatibleGroupTypes"
          :excludeSemanticTypes="excludedParentSemanticTypes"
          :set-value-text="false" />
      </f7-list-group>
    </f7-list>
  </group-box>
</template>

<style lang="stylus">
.item-form
  .item-inner
    display inherit !important
  .item-title
    font-weight inherit !important
  // Allow selecting and copying the value of disabled inputs (#4167) ...
  .disabled
    pointer-events unset !important
  // ... but keep disabled smart selects (e.g. Item type) from being opened
  .disabled .smart-select
    pointer-events none !important
</style>

<script>
import { provide } from 'vue'
import { f7 } from 'framework7-vue'

import WrappedListOutput from '@/components/util/wrapped-list-output.vue'
import SemanticsPicker from '@/components/tags/semantics-picker.vue'
import ItemPicker from '@/components/config/controls/item-picker.vue'
import GroupForm from '@/components/item/group-form.vue'
import TagInput from '@/components/tags/tag-input.vue'
import * as types from '@/assets/item-types.js'
import { Categories } from '@/assets/categories.js'

import { validateItemName } from '@/components/item/item-helpers'
import uomMixin from '@/components/item/uom-mixin'

export default {
  mixins: [uomMixin],
  props: {
    item: Object,
    items: {
      type: Array,
      default: () => []
    },
    createMode: Boolean,
    hideCategory: Boolean,
    hideType: Boolean,
    hideSemantics: Boolean,
    forceSemantics: Boolean,
    unitHint: String,
    stateDescription: String
  },
  components: {
    WrappedListOutput,
    SemanticsPicker,
    ItemPicker,
    GroupForm,
    TagInput
  },
  setup(props) {
    provide('item', props.item)
  },
  data() {
    return {
      types,
      unitAutocomplete: null,
      categoryAutocomplete: null,
      oldItemType: !this.createMode ? this.item.type.split(':')[0] : '',
      oldItemDimension: !this.createMode && this.item.type.split(':').length > 1 ? this.item.type.split(':')[1] : '',
      oldItemUnit: !this.createMode ? this.item.unitSymbol || '' : ''
    }
  },
  watch: {
    dimensionsReady(newValue, oldValue) {
      if (oldValue === false && newValue === true) this.initializeAutocompleteUnit()
    }
  },
  computed: {
    editable() {
      return this.createMode || (this.item && this.item.editable)
    },
    numberOfGroups() {
      return this.item.groupNames?.length.toString() || '0'
    },
    itemType: {
      get() {
        return this.item.type.split(':')[0]
      },
      set(newType) {
        this.item.type = newType
      }
    },
    itemDimension: {
      get() {
        const parts = this.item.type.split(':')
        return parts.length > 1 ? parts[1] : ''
      },
      set(newDimension) {
        if (!newDimension) {
          this.item.type = 'Number'
          return
        }
        const dimension = this.dimensions.find((d) => d.name === newDimension)
        this.item.type = 'Number:' + dimension.name
        this.itemUnit = this.unitHint ? this.unitHint : this.getUnitHint(dimension.name)
      }
    },
    itemUnit: {
      get() {
        return this.unit
      },
      set(newUnit) {
        this.item.unit = newUnit
      }
    },
    itemCategory: {
      get() {
        return this.item.category || ''
      },
      set(newCategory) {
        this.item.category = newCategory
      }
    },
    nameErrorMessage() {
      return validateItemName(this.item.name, this.items)
    },
    stateDescriptionPattern: {
      get() {
        if (this.item.stateDescriptionPattern) return this.item.stateDescriptionPattern
        return this.item.metadata?.stateDescription?.config.pattern || this.stateDescription || (this.createMode ? '%.0f %unit%' : '')
      },
      set(newPattern) {
        this.item.stateDescriptionPattern = newPattern
      }
    },
    compatibleGroupTypes() {
      if (!this.itemType) return null
      let compatibleGroupTypes = []
      compatibleGroupTypes.push(this.item.type)
      if (this.itemType === 'Number') {
        compatibleGroupTypes.push('Switch')
      }
      if (this.itemType === 'Color') {
        compatibleGroupTypes.push('Switch', 'Dimmer')
      }
      if (this.itemType === 'Dimmer') {
        compatibleGroupTypes.push('Switch')
      }
      return compatibleGroupTypes
    },
    excludedParentSemanticTypes() {
      const semanticType = this.item.metadata?.semantics?.value
      if (semanticType?.startsWith('Location')) return ['Equipment', 'Point']
      if (semanticType?.startsWith('Equipment')) return ['Point']
      return null
    }
  },
  methods: {
    typeChanged() {
      if (this.$refs.groupForm && this.$refs.groupForm.typeChanged()) return true
      if (!this.oldItemType) return false
      return this.oldItemType !== this.itemType
    },
    dimensionChanged() {
      if (this.$refs.groupForm && this.$refs.groupForm.dimensionChanged()) return true
      if (!this.oldItemDimension) return false
      return this.oldItemDimension !== this.dimension
    },
    unitChanged() {
      if (this.$refs.groupForm && this.$refs.groupForm.unitChanged()) return true
      return this.oldItemUnit && this.item.unit && this.oldItemUnit !== this.item.unit
    },
    revertChange() {
      if (this.itemType === 'Group') {
        this.$refs.groupForm.revertChange()
        return
      }
      if (!this.oldItemDimension) {
        this.item.type = this.oldItemType
        this.item.unit = ''
      } else {
        this.item.type = this.oldItemType + ':' + this.oldItemDimension
        this.item.unit = this.oldItemUnit
      }
    },
    initializeAutocompleteUnit() {
      if (this.hideType) return
      const self = this
      const unitControl = this.$refs.unit
      if (!unitControl || !unitControl.$el) return
      const inputElement = this.$$(unitControl.$el).find('input')
      this.unitAutocomplete = f7.autocomplete.create({
        inputEl: inputElement,
        openIn: 'dropdown',
        dropdownPlaceholderText: self.itemDimension ? self.getUnitHint(self.itemDimension) : '',
        source(query, render) {
          if (!self.itemDimension) {
            render([])
          }
          // item.unit can be set to unitHint from channel type, make sure it is at beginning of list
          let curatedUnits = self.itemDimension ? self.getUnitList(self.itemDimension) : []
          if (self.item.unit) {
            curatedUnits = [...new Set([self.item.unit].concat(curatedUnits))]
          }
          let allUnits = self.itemDimension ? self.getFullUnitList(self.itemDimension) : []
          if (!query || !query.length) {
            // Render curated list by default
            render(curatedUnits)
          } else {
            let units = curatedUnits.filter((u) => u.indexOf(query) >= 0)
            if (units.length) {
              // Show full curated list if in curated list
              render(curatedUnits)
            } else {
              // If no match filter on full list
              render(allUnits.filter((u) => u.indexOf(query) >= 0))
            }
          }
        }
      })
    },
    initializeAutocompleteCategory() {
      if (this.hideCategory) return
      const categoryControl = this.$refs.category
      if (!categoryControl || !categoryControl.$el) return
      const inputElement = this.$$(categoryControl.$el).find('input')
      this.categoryAutocomplete = f7.autocomplete.create({
        inputEl: inputElement,
        openIn: 'dropdown',
        source(query, render) {
          if (!query || !query.length) {
            render([])
          } else {
            render(Categories.filter((c) => c.toLowerCase().indexOf(query.toLowerCase()) >= 0))
          }
        }
      })
    },
    deleteGroup(event) {
      const group = event.target.previousSibling.innerText
      const groupIndex = this.item.groupNames.indexOf(group)
      if (groupIndex >= 0) {
        this.item.groupNames.splice(groupIndex, 1)
      }
    },
    async updateGroups(value) {
      const previousNames = [...this.item.groupNames]
      const currentType = this.semanticType(this.item)
      let availableItems = this.items
      if (!availableItems?.length) {
        availableItems = await this.$oh.api.get('/rest/items?staticDataOnly=true&metadata=semantics')
      }
      if (currentType) {
        const previousParents = previousNames
          .map((name) => availableItems.find((candidate) => candidate.name === name))
          .filter((candidate) => candidate && this.isSemanticParent(candidate))
        const proposedParents = value
          .map((name) => availableItems.find((candidate) => candidate.name === name))
          .filter((candidate) => candidate && this.isSemanticParent(candidate))
        const newParent =
          proposedParents.find((candidate) => !previousNames.includes(candidate.name)) ||
          (previousParents.length === 0 && proposedParents.length > 1 ? proposedParents[1] : null)
        const existingParent =
          previousParents.find((candidate) => candidate.name !== newParent?.name) ||
          (previousParents.length === 0 && proposedParents.length > 1 ? proposedParents[0] : null)
        if (existingParent && newParent) {
          f7.emit('modelPickerSelectionValidated', previousNames)
          f7.dialog
            .create({
              title: 'Semantic parent',
              text:
                `${currentType} "${this.itemLabel(this.item)}" already belongs to another semantic parent.<br><br>` +
                `Current parent:<br>- "${this.itemLabel(existingParent)}"<br><br>Switch parent to:<br>- "${this.itemLabel(newParent)}"?`,
              buttons: [
                {
                  text: 'Cancel',
                  color: 'gray',
                  keycodes: [27],
                  onClick: () => {
                    this.item.groupNames = [...previousNames]
                    f7.emit('modelPickerSelectionValidated', previousNames)
                  }
                },
                {
                  text: 'Switch',
                  strong: true,
                  keycodes: [13],
                  onClick: () => {
                    const parentNames = new Set(
                      value
                        .map((name) => availableItems.find((candidate) => candidate.name === name))
                        .filter((candidate) => candidate && this.isSemanticParent(candidate))
                        .map((candidate) => candidate.name)
                    )
                    const switchedNames = value.filter((name) => !parentNames.has(name))
                    switchedNames.push(newParent.name)
                    this.item.groupNames = switchedNames
                    f7.emit('modelPickerSelectionValidated', switchedNames)
                  }
                }
              ]
            })
            .open()
          return
        }
      }
      this.item.groupNames = value
    },
    semanticType(item) {
      const semantics = item?.metadata?.semantics?.value
      if (semantics?.startsWith('Location')) return 'Location'
      if (semantics?.startsWith('Equipment')) return 'Equipment'
      if (semantics?.startsWith('Point')) return 'Point'
      if (item?.tags?.some((tag) => tag.startsWith('Location'))) return 'Location'
      if (item?.tags?.some((tag) => tag.startsWith('Equipment'))) return 'Equipment'
      if (item?.tags?.some((tag) => tag.startsWith('Point'))) return 'Point'
      return null
    },
    isSemanticParent(item) {
      const semantics = item?.metadata?.semantics?.value
      return (
        semantics?.startsWith('Location') ||
        semantics?.startsWith('Equipment') ||
        item?.tags?.some((tag) => tag.startsWith('Location') || tag.startsWith('Equipment'))
      )
    },
    itemLabel(item) {
      return item?.label ? (item.name ? `${item.label} (${item.name})` : item.label) : item?.name
    },
    updateLabel(event) {
      if (this.createMode && (!this.item.name || this.item.name === this.$oh.utils.normalizeLabel(this.item.label))) {
        const inputElement = document.getElementById('input')
        inputElement.value = this.$oh.utils.normalizeLabel(event.target.value)
        inputElement.dispatchEvent(new Event('input'))
      }
      this.item.label = event.target.value
    }
  },
  mounted() {
    if (!this.item) return
    this.initializeAutocompleteCategory()
    if (this.dimensionsReady) this.initializeAutocompleteUnit()
    if (this.createMode && this.stateDescription && this.stateDescription !== this.item.stateDescriptionPattern) {
      // If there is a state description from the channel type that is different from the default,
      // set it as the item state description
      this.item.stateDescriptionPattern = this.stateDescription
    }
  },
  beforeUnmount() {
    if (this.unitAutocomplete) {
      f7.autocomplete.destroy(this.unitAutocomplete)
      this.unitAutocomplete = null
    }
    if (this.categoryAutocomplete) {
      f7.autocomplete.destroy(this.categoryAutocomplete)
      this.categoryAutocomplete = null
    }
  }
}
</script>
