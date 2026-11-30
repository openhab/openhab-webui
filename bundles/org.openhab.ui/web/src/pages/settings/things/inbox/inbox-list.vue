<template>
  <f7-page @page:afterin="onPageAfterIn" @page:afterout="stopEventSource">
    <f7-navbar>
      <oh-nav-content title="Inbox" back-link="Things" back-link-url="/settings/things/" :f7router>
        <template #right>
          <f7-link
            icon-md="material:done_all"
            @click="selection.toggleSelectionMode()"
            :text="!theme.md ? (selection.selectionMode ? 'Done' : 'Select') : ''" />
        </template>
      </oh-nav-content>
      <f7-subnavbar v-show="initSearchbar" :inner="false">
        <f7-searchbar
          v-if="initSearchbar"
          ref="searchbar"
          class="searchbar-inbox"
          :init="initSearchbar"
          custom-search
          @searchbar:search="search"
          @searchbar:clear="clearSearch"
          :disable-button="!theme.aurora" />
      </f7-subnavbar>
    </f7-navbar>
    <f7-toolbar v-if="selection.selectionMode" class="contextual-toolbar" :class="{ navbar: theme.md }" bottom-ios bottom-aurora>
      <list-selection-actions
        @close="selection.toggleSelectionMode"
        :remove-count="selection.selected.size"
        @remove="confirmActionOnSelection('delete')"
        :copy-count="selection.selected.size"
        @copy="copyFileDefinitionToClipboard(ObjectType.THING, [...selection.selected])">
        <template #extra-actions>
          <list-selection-action-link
            v-if="selectedIgnorable.size > 0"
            text="Ignore"
            :count="selectedIgnorable.size"
            tooltip="Ignore selected"
            icon-md="material:visibility_off"
            icon-ios="f7:eye_slash"
            icon-aurora="f7:eye_slash"
            color="orange"
            @click="confirmActionOnSelection('ignore')" />
          <list-selection-action-link
            v-if="selectedUnignorable.size > 0"
            text="Unignore"
            :count="selectedUnignorable.size"
            tooltip="Unignore selected"
            icon-md="material:visibility"
            icon-ios="f7:eye"
            icon-aurora="f7:eye"
            color="orange"
            @click="confirmActionOnSelection('unignore')" />
          <list-selection-action-link
            text="Approve"
            :count="selection.selected.size"
            tooltip="Approve selected"
            icon-md="material:thumb_up"
            icon-ios="f7:hand_thumbsup"
            icon-aurora="f7:hand_thumbsup"
            color="green"
            @click="confirmActionOnSelection('approve')" />
        </template>
      </list-selection-actions>
    </f7-toolbar>

    <f7-list-index
      v-show="groupBy === 'alphabetical' && !$device.desktop"
      ref="listIndex"
      list-el=".inbox-list"
      :scroll-list="true"
      :label="true" />

    <f7-block class="block-narrow">
      <f7-col>
        <div v-show="!ready || inboxCount > 0" class="searchbar-found padding-left padding-right">
          <f7-segmented strong tag="p">
            <f7-button :active="groupBy === 'alphabetical'" @click="switchGroupOrder('alphabetical')"> Alphabetical </f7-button>
            <f7-button :active="groupBy === 'binding'" @click="switchGroupOrder('binding')"> By binding </f7-button>
          </f7-segmented>
        </div>

        <group-box :title="listTitle">
          <template #after-title>
            <div class="header-controls">
              <template v-if="selection.selectionMode">
                <f7-link @click="selection.selectDeselectAll" :text="selection.allSelected ? 'Deselect all' : 'Select all'" />
                <span class="divider">|</span>
              </template>

              <label>
                Show ignored
                <f7-checkbox v-model:checked="showIgnored" @change="changeIgnored" />
              </label>
            </div>
          </template>

          <!-- skeleton for not ready -->
          <f7-list v-if="!ready" contacts-list class="col inbox-list" v-deferred>
            <f7-list-group>
              <f7-list-item
                v-for="n in 10"
                media-item
                :key="n"
                :class="`skeleton-text skeleton-effect-blink`"
                title="Label of the thing"
                subtitle="This contains the inbox UID"
                footer="binding:thingUID" />
            </f7-list-group>
          </f7-list>

          <f7-list v-else media-list class="searchbar-found col" :contacts-list="groupBy === 'alphabetical'">
            <f7-list-group v-for="(inboxWithInitial, initial) in filteredIndexedInbox" :key="initial">
              <f7-list-item v-if="inboxWithInitial.length" :title="initial" group-title />
              <f7-list-item
                v-for="entry in inboxWithInitial"
                :key="entry.thingUID"
                :link="true"
                media-item
                :checkbox="selection.selectionMode"
                :checked="selection.isSelected(entry.thingUID)"
                @click.ctrl="selection.ctrlClick(entry.thingUID)"
                @click.meta="selection.ctrlClick(entry.thingUID)"
                @click.exact="click($event, entry)"
                :title="entry.label"
                :subtitle="entry.representationProperty ? entry.properties[entry.representationProperty] : ''"
                :footer="entry.thingUID"
                :badge="entry.flag === 'IGNORED' ? 'IGNORED' : ''" />
            </f7-list-group>
          </f7-list>
          <f7-list v-if="ready && searchQuery && filteredItemIds.length === 0">
            <f7-list-item title="Nothing found" />
          </f7-list>
        </group-box>
      </f7-col>
    </f7-block>

    <f7-block v-if="ready && inboxCount === 0" class="block-narrow">
      <empty-state-placeholder icon="tray" title="inbox.title" text="inbox.text" />
    </f7-block>

    <template #fixed>
      <f7-fab v-show="!selection.selectionMode" position="right-bottom" color="theme-alt" href="/settings/things/add/">
        <f7-icon ios="f7:plus" md="material:add" aurora="f7:plus" />
        <f7-icon ios="f7:close" md="material:close" aurora="f7:close" />
      </f7-fab>
    </template>
  </f7-page>
</template>

<style lang="stylus" scoped>
.header-controls
  display: flex
  align-items: center
  gap: 8px

  .divider
    opacity: 0.4
    font-weight: 300

.searchbar-found
  @media (--media-MD-up)
    padding-left 0 !important
    padding-right 0 !important
</style>

/* Unscoped styles for root-level dynamic dialogs */
<style lang="stylus">
.thing-inbox-approve-dialog
  width auto
</style>

<script>
import { nextTick, shallowRef, reactive, ref, computed } from 'vue'
import { f7, theme } from 'framework7-vue'

import ThingInboxMixin from '@/pages/settings/things/thing-inbox-mixin'
import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'
import { showToast } from '@/js/dialog-promises'
import { BREAKPOINTS } from '@/js/constants/breakpoints'

import ListSelectionActions from '@/components/list/list-selection-actions.vue'
import ListSelectionActionLink from '@/components/list/list-selection-action-link.vue'

import { useSelection } from '@/components/useSelection'

export default {
  mixins: [ThingInboxMixin],
  props: {
    f7router: Object
  },
  components: {
    EmptyStatePlaceholder,
    ListSelectionActions,
    ListSelectionActionLink
  },
  setup() {
    const inbox = shallowRef([])
    const searchQuery = ref(null)
    const showIgnored = ref(false)

    const filteredInbox = computed(() => {
      let filteredInbox = inbox.value
      if (!showIgnored.value) {
        filteredInbox = filteredInbox.filter((e) => e.flag !== 'IGNORED')
      }
      if (searchQuery.value) {
        const query = searchQuery.value.toLowerCase()
        filteredInbox = filteredInbox.filter(
          (e) =>
            e.label.toLowerCase().includes(query) ||
            e.thingUID.toLowerCase().includes(query) ||
            e.properties[e.representationProperty]?.toLowerCase()?.includes(query)
        )
      }
      return filteredInbox
    })

    const filteredItemIds = computed(() => filteredInbox.value.map((e) => e.thingUID))
    const selection = reactive(useSelection(filteredItemIds))

    return { f7, theme, BREAKPOINTS, inbox, selection, filteredInbox, filteredItemIds, searchQuery, showIgnored }
  },
  data() {
    return {
      ready: false,
      loading: false,
      initSearchbar: false,
      things: [], // for validating thingUIDs against existing things
      groupBy: 'alphabetical',
      eventSource: null
    }
  },
  computed: {
    inboxCount() {
      if (!this.inbox) return 0
      return this.showIgnored ? this.inbox.length : this.inbox.filter((e) => e.flag !== 'IGNORED').length
    },
    filteredIndexedInbox() {
      if (this.groupBy === 'alphabetical') {
        return this.filteredInbox.reduce((prev, entry, i, inbox) => {
          const initial = entry.label.substring(0, 1).toUpperCase()
          if (!prev[initial]) {
            prev[initial] = []
          }
          prev[initial].push(entry)

          return prev
        }, {})
      } else {
        const bindingGroups = this.filteredInbox.reduce((prev, entry, i, inbox) => {
          const binding = entry.thingUID.split(':')[0]
          if (!prev[binding]) {
            prev[binding] = []
          }
          prev[binding].push(entry)

          return prev
        }, {})
        return Object.keys(bindingGroups)
          .sort((a, b) => a.localeCompare(b))
          .reduce((objEntries, key) => {
            objEntries[key] = bindingGroups[key]
            return objEntries
          }, {})
      }
    },
    selectedIgnorable() {
      return new Set(
        this.inbox.filter((entry) => this.selection.selected.has(entry.thingUID) && entry.flag !== 'IGNORED').map((entry) => entry.thingUID)
      )
    },
    selectedUnignorable() {
      return new Set(
        this.inbox.filter((entry) => this.selection.selected.has(entry.thingUID) && entry.flag === 'IGNORED').map((entry) => entry.thingUID)
      )
    },
    listTitle() {
      if (!this.ready) return ''

      const prefix = this.searchQuery ? `${this.filteredItemIds.length} of ` : ''
      const suffix = this.selection.selected.size != 0 ? `, ${this.selection.selected.size} selected` : ''

      return `${prefix}${this.inboxCount} Inbox entries${suffix}`
    }
  },
  methods: {
    load() {
      this.loading = true
      this.$oh.api.get('/rest/inbox?includeIgnored=true').then((data) => {
        this.inbox = data.sort((a, b) => a.label.localeCompare(b.label))
        this.initSearchbar = true
        this.loading = false
        nextTick(() => {
          if (this.$refs.listIndex) this.$refs.listIndex.update()
          nextTick(() => {
            if (this.$device.desktop && this.$refs.searchbar) {
              this.$refs.searchbar.$el.f7Searchbar.$inputEl[0].focus()
            }
          })
        })
        this.$oh.api.get('/rest/things?summary=true&staticDataOnly=true').then((things) => {
          this.things = things
          this.ready = true
        })
      })
    },
    switchGroupOrder(groupBy) {
      this.groupBy = groupBy
      const searchbar = this.$refs.searchbar.$el.f7Searchbar
      const filterQuery = searchbar.query
      nextTick(() => {
        if (filterQuery) {
          searchbar.clear()
          searchbar.search(filterQuery)
        }
        if (groupBy === 'alphabetical') this.$refs.listIndex.update()
      })
    },
    onPageAfterIn() {
      this.load()
      this.startEventSource()
    },
    startEventSource() {
      this.eventSource = this.$oh.sse.connect('/rest/events?topics=openhab/inbox/*', null, (event) => {
        // const topicParts = event.topic.split('/')
        this.load()
      })
    },
    stopEventSource() {
      this.$oh.sse.close(this.eventSource)
      this.eventSource = null
    },
    click(event, thing) {
      if (this.selection.selectionMode) {
        this.selection.toggleItemSelection(thing.thingUID)
      } else {
        this.openEntryActions(thing)
      }
    },
    openEntryActions(thing) {
      let ignored = thing.flag === 'IGNORED'
      let actions = f7.actions.create({
        convertToPopover: true,
        closeOnEscape: true,
        buttons: [
          [
            {
              text: thing.label,
              label: true
            }
          ],
          [
            this.entryActionsAddAsThingButton(thing, this.load),
            this.entryActionsCopyThingDefinitionButton(thing),
            this.entryActionsIgnoreButton(thing, this.load, ignored)
          ],
          [this.entryActionsRemoveButton(thing, this.load)]
        ]
      })

      actions.open()
    },
    changeIgnored() {
      setTimeout(() => {
        this.$refs.listIndex.update()
      })
    },
    confirmActionOnSelection(action) {
      const vm = this

      let title, message
      switch (action) {
        case 'delete':
          title = 'Remove Inbox Entries'
          message = `Remove ${this.selection.selected.size} selected entries?`
          break
        case 'approve':
          title = 'Approve Inbox Entries'
          message = `Approve ${this.selection.selected.size} selected entries?`
          break
        case 'ignore':
          title = 'Ignore Inbox Entries'
          message = `Ignore ${this.selectedIgnorable.size} selected entries?`
          break
        case 'unignore':
          title = 'Unignore Inbox Entries'
          message = `Unignore ${this.selectedUnignorable.size} selected entries?`
          break
      }

      f7.dialog.confirm(message, title, () => {
        vm.performActionOnSelection(action)
      })
    },
    performActionOnSelection(action) {
      let progressMessage, successMessage, promises
      let searchFor = null
      switch (action) {
        case 'delete':
          progressMessage = 'Removing Inbox Entries...'
          successMessage = `${this.selection.selected.size} entries removed`
          promises = [...this.selection.selected].map((uid) => this.$oh.api.delete('/rest/inbox/' + uid))
          break
        case 'approve':
          progressMessage = 'Approving Inbox Entries...'
          successMessage = `${this.selection.selected.size} entries approved`
          promises = [...this.selection.selected].map((uid) =>
            this.$oh.api.postPlain('/rest/inbox/' + uid + '/approve', this.inbox.find((e) => e.thingUID === uid).label)
          )
          searchFor = 'uid:' + [...this.selection.selected].map((uid) => '=' + uid).join(',')
          break
        case 'ignore':
          progressMessage = 'Ignoring Inbox Entries...'
          successMessage = `${this.selectedIgnorable.size} entries ignored`
          promises = [...this.selectedIgnorable].map((uid) => this.$oh.api.postPlain('/rest/inbox/' + uid + '/ignore'))
          break
        case 'unignore':
          progressMessage = 'Unignoring Inbox Entries...'
          successMessage = `${this.selectedUnignorable.size} entries unignored`
          promises = [...this.selectedUnignorable].map((uid) => this.$oh.api.postPlain('/rest/inbox/' + uid + '/unignore'))
          break
      }

      let dialog = f7.dialog.progress(progressMessage)

      Promise.all(promises)
        .then(() => {
          showToast(successMessage)
          // Use exact matching (=) so that approved Things don't also match other Things whose UIDs contain them
          this.selection.clearSelection()
          dialog.close()
          if (searchFor) {
            this.f7router.navigate('/settings/things/', {
              props: {
                searchFor
              }
            })
          } else {
            this.load()
          }
        })
        .catch((err) => {
          dialog.close()
          this.load()
          console.error(err)
          f7.dialog.alert('An error occurred: ' + err)
        })
    },
    search(searchbar, query, previousQuery) {
      if (query) {
        this.searchQuery = query
      } else {
        this.clearSearch()
      }
    },
    clearSearch() {
      this.searchQuery = null
    }
  }
}
</script>
