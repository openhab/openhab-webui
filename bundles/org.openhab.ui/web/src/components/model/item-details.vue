<template>
  <f7-card v-if="model" @page:beforein="onPageBeforeIn" @page:beforeout="onPageBeforeOut">
    <f7-card-content>
      <f7-list media-list accordion-list>
        <ul>
          <item v-if="!createMode" :item="model.item" :link="'/settings/items/' + model.item.name" :context="context" :no-tags="editMode" />
          <!-- <f7-list-button v-if="!editMode && !createMode" color="theme-alt" title="Edit Item" @click="editMode = true">Edit Item</f7-list-button> -->
        </ul>
      </f7-list>

      <div v-if="editMode" class="padding-top">
        <item-form :item="editedItem" :items="items" :hide-type="true" :force-semantics="forceSemantics" />
      </div>
      <div v-else-if="createMode" class="padding-top">
        <item-form :item="editedItem" :items="items" :createMode="true" :force-semantics="forceSemantics" />
      </div>
    </f7-card-content>
    <f7-card-footer v-if="createMode || editMode" key="item-card-buttons">
      <f7-button v-if="createMode" color="theme-alt" fill raised @click="create"> Create </f7-button>
      <f7-button v-else v-show="model.item.editable" color="theme-alt" fill raised @click="save"> Save </f7-button>
      <f7-button v-if="model.item.editable" color="theme-alt" @click="cancel"> Cancel </f7-button>
      <f7-button
        v-else
        color="theme-alt"
        @click="cancel"
        icon-ios="material:expand_less"
        icon-md="material:expand_less"
        icon-aurora="material:expand_less">
        Hide Details
      </f7-button>
    </f7-card-footer>
    <f7-card-footer v-else key="item-card-buttons-edit-mode">
      <f7-button
        v-if="model.item.editable"
        color="theme-alt"
        @click="edit"
        icon-ios="material:expand_more"
        icon-md="material:expand_more"
        icon-aurora="material:expand_more">
        Edit
      </f7-button>
      <f7-button v-if="model.item.editable" color="red" @click="remove"> Remove </f7-button>
      <f7-button
        v-else
        color="theme-alt"
        @click="edit"
        icon-ios="material:expand_more"
        icon-md="material:expand_more"
        icon-aurora="material:expand_more">
        View Details
      </f7-button>
    </f7-card-footer>
  </f7-card>
</template>

<script>
import { f7 } from 'framework7-vue'

import Item from '@/components/item/item.vue'
import ItemForm from '@/components/item/item-form.vue'
import ItemMixin from '@/components/item/item-mixin'
import { showToast } from '@/js/dialog-promises'

export default {
  mixins: [ItemMixin],
  props: {
    model: Object,
    links: Array,
    items: Array,
    context: Object
  },
  components: {
    Item,
    ItemForm
  },
  emits: ['item-created', 'item-removed', 'cancel-create', 'item-updated'],
  data() {
    return {
      editMode: false,
      createMode: false,
      forceSemantics: false,
      editedItem: {}
    }
  },
  mounted() {
    this.onModelChange()
  },
  methods: {
    onPageBeforeIn() {
      if (window) {
        window.addEventListener('keydown', this.keyDown)
      }
    },
    onPageBeforeOut() {
      if (window) {
        window.removeEventListener('keydown', this.keyDown)
      }
    },
    keyDown(ev) {
      if (ev.keyCode === 46) {
        // delete key
        this.remove()
        ev.stopPropagation()
        ev.preventDefault()
      }
    },
    onModelChange() {
      this.editMode = false
      this.createMode = false
      this.forceSemantics = false
      if (this.model.item.created === false) {
        this.editedItem = Object.assign({}, this.model.item)
        this.createMode = true
        if (this.model.item.metadata && this.model.item.metadata.semantics) {
          this.forceSemantics = true
        }
      }
    },
    save() {
      this.editMode = false
      this.saveItem(this.editedItem)
        .then(() => {
          showToast('Item updated')
          this.$emit('item-updated', this.editedItem)
        })
        .catch((err) => {
          showToast('Item not saved: ' + err)
        })
    },
    create() {
      this.editMode = false

      // TODO properly validate item
      if (!this.editedItem.name) return

      this.saveItem(this.editedItem)
        .then(() => {
          showToast('Item created')
          this.model.item = this.editedItem
          this.model.item.created = true
          this.model.item.editable = true
          this.$emit('item-created', this.model.item)
          this.onModelChange()
        })
        .catch((err) => {
          showToast('Item not created: ' + err)
        })
    },
    remove() {
      const vm = this

      f7.dialog.confirm('Remove ' + this.model.item.name + '?', 'Remove Item', () => {
        vm.doRemove()
      })
    },
    doRemove() {
      this.editMode = false

      this.$oh.api
        .delete('/rest/items/' + this.model.item.name)
        .then((data) => {
          showToast('Item removed')
          this.model.item.created = true
          this.model.item.editable = true
          this.$emit('item-removed', this.model.item)
          this.onModelChange()
        })
        .catch((err) => {
          showToast('Item not removed: ' + err)
        })
    },
    edit() {
      this.editMode = true
      this.editedItem = Object.assign({}, this.model.item)
    },
    cancel() {
      if (this.createMode) {
        this.$emit('cancel-create')
      }
      this.createMode = false
      this.editMode = false
      this.editedItem = {}
    }
  },
  watch: {
    model() {
      this.onModelChange()
    }
  }
}
</script>
