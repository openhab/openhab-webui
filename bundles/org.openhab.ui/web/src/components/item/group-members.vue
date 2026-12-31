<template>
  <group-box title="Members">
    <f7-list>
      <ul v-if="!editMembers">
        <item
          v-for="member in sortedGroupMembers"
          :key="member.name"
          :item="member"
          :link="'/settings/items/' + member.name"
          :context="context" />
        <!-- <f7-list-button @click="enableEditMode" color="theme-alt" title="Add or Remove Members" /> -->
      </ul>
      <f7-list-group v-if="editMembers">
        <item-picker
          :multiple="true"
          name="groupMembers"
          :value="pickedMemberNames"
          label="Members"
          :editableOnly="true"
          :filterType="compatibleItemTypes"
          :excludeSemanticTypes="excludedMemberSemanticTypes"
          :showFilterToggle="true"
          @input="updatePickedMembers" />
      </f7-list-group>
    </f7-list>
    <f7-card-footer>
      <f7-button v-if="!editMembers" color="theme-alt" @click="enableEditMode"> Change </f7-button>
      <f7-button v-if="editMembers" color="theme-alt" fill raised @click="updateMembers"> Apply </f7-button>
      <f7-button v-if="editMembers" color="theme-alt" @click="cancelEditMode"> Cancel </f7-button>
    </f7-card-footer>
  </group-box>
</template>

<script>
import { f7 } from 'framework7-vue'

import Item from './item.vue'
import ItemPicker from '@/components/config/controls/item-picker.vue'
import { showToast } from '@/js/dialog-promises'

export default {
  props: {
    groupItem: Object,
    context: Object
  },
  components: {
    Item,
    ItemPicker
  },
  emits: ['updated'],
  data() {
    return {
      editMembers: false,
      pickedMemberNames: [],
      semanticParentUpdates: {}
    }
  },
  computed: {
    editableMemberNames() {
      return this.groupItem.members.filter((m) => m.editable).map((m) => m.name)
    },
    sortedGroupMembers() {
      return this.groupItem.members.toSorted((a, b) => (a.label || a.name).localeCompare(b.label || b.name))
    },
    compatibleItemTypes() {
      const groupType = this.groupItem.groupType
      if (groupType) {
        let compatibleItemTypes = []
        compatibleItemTypes.push(groupType)
        if (groupType.startsWith('Number')) {
          compatibleItemTypes.push('Switch')
        }
        if (groupType === 'Color') {
          compatibleItemTypes.push('Switch', 'Dimmer')
        }
        if (groupType === 'Dimmer') {
          compatibleItemTypes.push('Switch')
        }
        return compatibleItemTypes
      } else {
        return null
      }
    },
    excludedMemberSemanticTypes() {
      const semanticType = this.groupItem.metadata?.semantics?.value
      if (semanticType?.startsWith('Equipment')) return ['Location']
      if (semanticType?.startsWith('Point')) return ['Location', 'Equipment']
      return null
    }
  },
  methods: {
    enableEditMode() {
      this.pickedMemberNames = this.editableMemberNames
      this.semanticParentUpdates = {}
      this.editMembers = true
    },
    cancelEditMode() {
      this.semanticParentUpdates = {}
      this.editMembers = false
    },
    async updatePickedMembers(value) {
      const previousNames = [...this.pickedMemberNames]
      const newlyPickedNames = value.filter((name) => !previousNames.includes(name))
      this.pickedMemberNames = [...value]

      const groupSemantics = this.groupItem.metadata?.semantics?.value
      if (!groupSemantics?.startsWith('Location') && !groupSemantics?.startsWith('Equipment')) return

      let availableItems = await this.$oh.api.get('/rest/items?staticDataOnly=true&metadata=semantics')
      for (const memberName of newlyPickedNames) {
        const member = availableItems.find((item) => item.name === memberName)
        if (!member?.metadata?.semantics) continue

        const memberSemantics = member.metadata.semantics
        const memberValue = memberSemantics.value || ''
        if (!memberValue.startsWith('Location') && !memberValue.startsWith('Equipment') && !memberValue.startsWith('Point')) continue

        const config = memberSemantics.config || {}
        const existingParentName = config.hasLocation || config.isPointOf || config.isPartOf
        if (!existingParentName || existingParentName === this.groupItem.name) continue

        const existingParent = availableItems.find((item) => item.name === existingParentName)
        const existingParentSemantics = existingParent?.metadata?.semantics?.value
        if (!existingParentSemantics?.startsWith('Location') && !existingParentSemantics?.startsWith('Equipment')) continue

        await new Promise((resolve) => {
          f7.dialog
            .create({
              title: 'Semantic parent',
              text:
                `Item "${this.itemLabel(member)}" is already assigned to another semantic parent.<br><br>` +
                `Current parent:<br>- "${this.itemLabel(existingParent)}"<br><br>Change its parent to:<br>- "${this.itemLabel(this.groupItem)}"?`,
              buttons: [
                {
                  text: 'Cancel',
                  color: 'gray',
                  keycodes: [27],
                  onClick: () => {
                    this.pickedMemberNames = this.pickedMemberNames.filter((name) => name !== memberName)
                    delete this.semanticParentUpdates[memberName]
                    resolve()
                  }
                },
                {
                  text: 'Change',
                  strong: true,
                  keycodes: [13],
                  onClick: () => {
                    this.semanticParentUpdates[memberName] = existingParentName
                    resolve()
                  }
                }
              ]
            })
            .open()
        })
      }
    },
    itemLabel(item) {
      return item?.label ? (item.name ? `${item.label} (${item.name})` : item.label) : item?.name
    },
    updateMembers() {
      const itemsToAdd = this.pickedMemberNames.filter((m) => !this.editableMemberNames.includes(m))
      const itemsToRemove = this.editableMemberNames.filter((m) => !this.pickedMemberNames.includes(m))

      if (!itemsToAdd.length && !itemsToRemove.length) {
        f7.dialog.alert('Nothing to change')
        return
      }
      if (itemsToAdd.indexOf(this.groupItem.name) >= 0) {
        f7.dialog.alert('Cannot add this group as a member of itself')
        return
      }
      // Note: this routine doesn't check cyclic memberships

      const vm = this
      f7.dialog.confirm(
        `This will add ${itemsToAdd.length} item(s) and remove ${itemsToRemove.length} item(s) from this group. Continue?`,
        'Add or Remove Members',
        () => {
          const promises = [
            ...itemsToAdd.map((item) => this.$oh.api.put(`/rest/items/${vm.groupItem.name}/members/${item}`)),
            ...itemsToRemove.map((item) => this.$oh.api.delete(`/rest/items/${vm.groupItem.name}/members/${item}`)),
            ...Object.entries(vm.semanticParentUpdates).map(([itemName, oldParentName]) =>
              vm.$oh.api.delete(`/rest/items/${oldParentName}/members/${itemName}`)
            )
          ]

          Promise.all(promises)
            .then((d) => {
              this.$emit('updated')
              showToast('Member list updated')
              this.editMembers = false
            })
            .catch((err) => {
              f7.dialog.alert('Error while updating the member list: ' + err)
            })
        }
      )
    }
  }
}
</script>
