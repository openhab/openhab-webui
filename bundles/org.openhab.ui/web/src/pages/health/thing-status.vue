<template>
  <f7-page @page:afterin="onPageAfterIn" @page:beforeout="onPageBeforeOut">
    <f7-navbar>
      <oh-nav-content title="Thing Status" back-link="Health" back-link-url="/health/" :f7router>
        <template #right>
          <f7-link
            v-if="tab !== 'silenced'"
            icon-md="material:done_all"
            :text="!theme.md ? (selecting ? 'Done' : 'Select') : ''"
            @click="toggleSelecting" />
        </template>
      </oh-nav-content>
      <f7-subnavbar :inner="false">
        <f7-searchbar
          custom-search
          placeholder="Search things"
          :disable-button="!theme.aurora"
          @searchbar:search="search"
          @searchbar:clear="clearSearch"
          @searchbar:disable="clearSearch" />
      </f7-subnavbar>
    </f7-navbar>
    <f7-toolbar v-if="selecting" class="contextual-toolbar" bottom>
      <f7-link @click="toggleSelectAll"> {{ allSelected ? 'Deselect all' : 'Select all' }} </f7-link>
      <span>{{ selected.length }} selected</span>
      <div class="display-flex">
        <f7-link
          v-if="tab === 'unstable'"
          color="blue"
          class="margin-right"
          :class="{ disabled: !selected.length }"
          tooltip="Acknowledge the outages of the selected things up to now"
          @click="dismissSelected">
          Dismiss
        </f7-link>
        <f7-link
          color="orange"
          :class="{ disabled: !selected.length }"
          tooltip="Hide the selected things from the health lists and issue count"
          @click="silenceSelected">
          Silence
        </f7-link>
      </div>
    </f7-toolbar>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-footer class="padding-horizontal">
          Things that are not online, and things that have gone offline since they were last dismissed. Outages caused by a bridge are
          counted separately. Silence things that are known to misbehave to hide them here. Outages in maintenance windows are not counted.
          <span v-if="trackingStart"> Tracking since {{ formatDate(trackingStart) }}.</span>
        </f7-block-footer>
        <div class="padding-horizontal maintenance-button">
          <f7-button
            small
            outline
            icon-f7="wrench"
            icon-size="16"
            href="/health/things/maintenance"
            tooltip="Periods in which status changes are not counted as outages">
            Maintenance windows
          </f7-button>
        </div>
        <f7-card v-for="occurrence in activeMaintenance" :key="occurrence.label + occurrence.start" class="maintenance-active">
          <f7-card-content>
            <f7-icon f7="wrench" size="18" class="margin-right-half" />
            <f7-link href="/health/things/maintenance" class="margin-right-half">Maintenance window</f7-link>
            <b>{{ occurrence.label }}</b
            >&nbsp;is active until {{ formatDate(occurrence.end) }}. Outages that start and end in it are not counted.
          </f7-card-content>
        </f7-card>
        <div class="padding-left padding-right">
          <f7-segmented strong tag="p">
            <f7-button :active="tab === 'unstable'" @click="tab = 'unstable'"> Unstable ({{ counts.unstable }}) </f7-button>
            <f7-button :active="tab === 'notOnline'" @click="tab = 'notOnline'"> Not online ({{ counts.notOnline }}) </f7-button>
            <f7-button :active="tab === 'silenced'" @click="tab = 'silenced'"> Silenced ({{ counts.silenced }}) </f7-button>
          </f7-segmented>
        </div>
        <group-box v-for="(section, index) in sections" :key="section.id" :title="section.title">
          <template v-if="index === 0" #after-title>
            <label class="advanced-label">
              <f7-checkbox v-model:checked="groupedByBridge" />
              Group by bridge
            </label>
          </template>
          <f7-list v-if="!ready" media-list>
            <f7-list-item
              v-for="n in 5"
              :key="n"
              media-item
              class="skeleton-text skeleton-effect-blink"
              title="Label of the thing"
              subtitle="Status summary"
              footer="Thing UID"
              after="status" />
          </f7-list>
          <f7-list v-else-if="section.groups.length" media-list class="thing-status-list" :class="{ 'grouped-by-bridge': groupedByBridge }">
            <f7-list-group v-for="group in section.groups" :key="group.bridgeUID || '-'">
              <li v-if="groupedByBridge" class="list-group-title bridge-group-title">
                <template v-if="group.bridgeUID">
                  <div class="bridge-group-heading">
                    <f7-link :href="`/health/things/${encodeURIComponent(group.bridgeUID)}`" class="bridge-group-label">
                      Bridge: {{ group.bridge?.label || group.bridgeUID }}
                    </f7-link>
                    <f7-button
                      v-if="section.id === 'unstable' && !selecting"
                      small
                      fill
                      color="blue"
                      class="bridge-dismiss"
                      :tooltip="`Dismiss the bridge and its ${bridgeAndChildren(group.bridgeUID).length - 1} thing(s)`"
                      @click="dismissBridge(group.bridgeUID)">
                      Dismiss all
                    </f7-button>
                    <f7-badge
                      v-if="group.bridge"
                      class="bridge-group-badge"
                      :class="{ 'without-chevron': selecting }"
                      :color="thingStatusBadgeColor(group.bridge.statusInfo)"
                      :tooltip="group.bridge.statusInfo.description || null">
                      {{ thingStatusBadgeText(group.bridge.statusInfo) }}
                    </f7-badge>
                  </div>
                  <div class="bridge-group-uid">{{ group.bridgeUID }}</div>
                </template>
                <div v-else class="bridge-group-heading">Standalone things</div>
              </li>
              <f7-list-item
                v-for="thing in group.things"
                :key="thing.UID"
                media-item
                :swipeout="!selecting"
                :checkbox="selecting"
                :checked="selecting && selected.includes(thing.UID) ? true : null"
                :link="selecting ? null : `/health/things/${encodeURIComponent(thing.UID)}`"
                @change="(event) => setSelected(thing.UID, event.target.checked)"
                :title="thing.label || thing.UID"
                :subtitle="summary(thing, section.id)"
                :footer="thing.UID">
                <template #after>
                  <f7-badge :color="thingStatusBadgeColor(thing.statusInfo)" :tooltip="thing.statusInfo.description || null">
                    {{ thingStatusBadgeText(thing.statusInfo) }}
                  </f7-badge>
                </template>
                <f7-swipeout-actions right>
                  <f7-swipeout-button v-if="section.id === 'unstable'" color="blue" close @click="dismiss(thing)">
                    Dismiss
                  </f7-swipeout-button>
                  <f7-swipeout-button color="orange" close @click="setSilenced(thing, !thing.silenced)">
                    {{ thing.silenced ? 'Unsilence' : 'Silence' }}
                  </f7-swipeout-button>
                </f7-swipeout-actions>
              </f7-list-item>
            </f7-list-group>
          </f7-list>
          <f7-block-footer v-else class="padding">
            {{ section.emptyText }}
          </f7-block-footer>
        </group-box>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<style lang="stylus">
.maintenance-button
  display flex
  justify-content flex-end
  margin-bottom 8px
  .button
    width auto
    padding 0 12px
    gap 6px
.thing-status-list.grouped-by-bridge
  .list-group + .list-group
    margin-top 16px
  .bridge-group-title
    display flex
    flex-direction column
    align-items flex-start
    justify-content center
    height auto
    line-height normal
    padding-top 8px
    padding-bottom 8px
    white-space normal
  .bridge-group-heading
    align-self stretch
    display flex
    align-items center
    gap 8px
    font-size 15px
    font-weight 600
    color var(--f7-text-color)
  .bridge-group-label
    color inherit
    margin-right auto
  .bridge-dismiss
    width auto
  // in line with the status badges of the things, whose links leave room for a chevron
  .bridge-group-badge
    margin-right var(--f7-list-chevron-icon-area)
    &.without-chevron
      margin-right 0
  .bridge-group-uid
    margin-top 2px
    font-size 12px
    font-weight normal
    color var(--f7-list-item-footer-text-color)
.maintenance-active
  background rgba(100, 130, 200, 0.15)
  .card-content
    display flex
    align-items center
</style>

<script>
import { f7, theme } from 'framework7-vue'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { thingStatusBadgeColor, thingStatusBadgeText } from '@/components/thing/thing-helpers'
import { bridgeAndChildren, formatDuration, groupByBridge, thingsForList, unacknowledgedOutages } from '@/pages/health/thing-health'

const LIST_TITLES = {
  notOnline: 'Not online',
  disabled: 'Disabled',
  unstable: 'Unstable',
  silenced: 'Silenced'
}

const EMPTY_TEXTS = {
  notOnline: 'All enabled things are online.',
  unstable: 'No thing has gone offline since it was last dismissed.',
  silenced: 'No thing is silenced.'
}

// the lists shown in each tab; disabled things are listed below the things that are not online
const TAB_LISTS = {
  notOnline: ['notOnline', 'disabled'],
  unstable: ['unstable'],
  silenced: ['silenced']
}

export default {
  props: {
    f7router: Object
  },
  setup() {
    return { theme, thingStatusBadgeColor, thingStatusBadgeText }
  },
  data() {
    return {
      ready: false,
      things: [],
      trackingStart: null,
      activeMaintenance: [],
      tab: 'unstable',
      groupedByBridge: true,
      query: '',
      now: Date.now(),
      eventSource: null,
      reloadTimer: null,
      clockTimer: null,
      selecting: false,
      selected: []
    }
  },
  computed: {
    filteredThings() {
      const query = this.query.toLowerCase()
      if (!query) return this.things
      return this.things.filter((thing) => [thing.UID, thing.label, thing.bridgeUID].join('|').toLowerCase().includes(query))
    },
    counts() {
      return {
        notOnline: thingsForList(this.filteredThings, 'notOnline').length,
        unstable: thingsForList(this.filteredThings, 'unstable').length,
        silenced: thingsForList(this.filteredThings, 'silenced').length
      }
    },
    selectableUIDs() {
      return TAB_LISTS[this.tab].flatMap((list) => thingsForList(this.filteredThings, list).map((thing) => thing.UID))
    },
    allSelected() {
      return this.selectableUIDs.length > 0 && this.selectableUIDs.every((uid) => this.selected.includes(uid))
    },
    sections() {
      return (
        TAB_LISTS[this.tab]
          .map((id) => {
            const things = thingsForList(this.filteredThings, id)
            const groups = !things.length ? [] : this.groupedByBridge ? groupByBridge(things, this.things) : [{ things }]
            return { id, title: `${LIST_TITLES[id]} (${things.length})`, groups, emptyText: EMPTY_TEXTS[id] }
          })
          // an empty list is only shown as the first list of a tab, to explain that there is nothing to show
          .filter((section, index) => index === 0 || section.groups.length)
      )
    }
  },
  watch: {
    tab() {
      this.selecting = false
      this.selected = []
    },
    selectableUIDs(uids) {
      // drop things that are no longer listed, e.g. after they were dismissed elsewhere
      this.selected = this.selected.filter((uid) => uids.includes(uid))
    }
  },
  methods: {
    onPageAfterIn() {
      this.load()
      if (!this.eventSource) this.startEventSource()
      if (!this.clockTimer) this.clockTimer = setInterval(() => (this.now = Date.now()), 30000)
    },
    onPageBeforeOut() {
      this.stopEventSource()
      clearTimeout(this.reloadTimer)
      this.reloadTimer = null
      clearInterval(this.clockTimer)
      this.clockTimer = null
    },
    load() {
      return this.$oh.api.get('/rest/things/health').then((data) => {
        this.trackingStart = data.trackingStart
        this.activeMaintenance = data.activeMaintenance || []
        this.things = data.things || []
        this.now = Date.now()
        this.ready = true
      })
    },
    scheduleReload() {
      // status changes of a bridge cascade to its things, so collect bursts of events into one reload
      clearTimeout(this.reloadTimer)
      this.reloadTimer = setTimeout(() => {
        this.reloadTimer = null
        this.load()
      }, 1000)
    },
    startEventSource() {
      this.eventSource = this.$oh.sse.connect(
        '/rest/events?topics=openhab/things/*/statuschanged,openhab/things/*/added,openhab/things/*/removed',
        null,
        () => this.scheduleReload()
      )
    },
    stopEventSource() {
      if (this.eventSource) this.$oh.sse.close(this.eventSource)
      this.eventSource = null
    },
    search(searchbar, query) {
      this.query = query || ''
    },
    clearSearch() {
      this.query = ''
    },
    formatDate(millis) {
      return new Date(millis).toLocaleString(useRuntimeStore().locale)
    },
    summary(thing, list) {
      if (list === 'notOnline') {
        return `Not online for ${formatDuration(this.now - thing.statusSince)}`
      }
      if (list === 'disabled') {
        return `Disabled for ${formatDuration(this.now - thing.statusSince)}`
      }
      const parts = []
      if (list === 'unstable') {
        parts.push(`${unacknowledgedOutages(thing)} outage(s)`)
      } else {
        parts.push(`${thing.ownOutages + thing.bridgeOutages} outage(s)`)
      }
      if (thing.bridgeOutages > 0) parts.push(`${thing.bridgeOutages} caused by bridge`)
      if (thing.averageUptime) parts.push(`avg. uptime ${formatDuration(thing.averageUptime)}`)
      const last = thing.lastOutage
      if (last) {
        const lasted = last.end ? `lasted ${formatDuration(last.duration)}` : 'ongoing'
        parts.push(`last ${formatDuration(this.now - last.start)} ago, ${lasted}`)
      }
      return parts.join(' · ')
    },
    toggleSelecting() {
      this.selecting = !this.selecting
      this.selected = []
    },
    setSelected(uid, checked) {
      const others = this.selected.filter((selectedUID) => selectedUID !== uid)
      this.selected = checked ? [...others, uid] : others
    },
    toggleSelectAll() {
      this.selected = this.allSelected ? [] : [...this.selectableUIDs]
    },
    requestDismiss(uid) {
      return this.$oh.api.postPlain(`/rest/things/health/${encodeURIComponent(uid)}/dismiss`, '')
    },
    requestSilenced(uid, silenced) {
      return this.$oh.api.putPlain(`/rest/things/health/${encodeURIComponent(uid)}/silenced`, silenced.toString())
    },
    applyToSelected(request, failureText) {
      if (!this.selected.length) return
      Promise.all(this.selected.map((uid) => request(uid)))
        .catch((err) => f7.dialog.alert(`${failureText}: ${err}`))
        .finally(() => {
          this.selecting = false
          this.selected = []
          this.load()
        })
    },
    dismissSelected() {
      this.applyToSelected((uid) => this.requestDismiss(uid), 'Could not dismiss all selected things')
    },
    silenceSelected() {
      this.applyToSelected((uid) => this.requestSilenced(uid, true), 'Could not silence all selected things')
    },
    bridgeAndChildren(bridgeUID) {
      return bridgeAndChildren(bridgeUID, this.things)
    },
    dismissBridge(bridgeUID) {
      // all things of the bridge, also those that are only offline at the moment
      Promise.all(this.bridgeAndChildren(bridgeUID).map((uid) => this.requestDismiss(uid)))
        .catch((err) => f7.dialog.alert('Could not dismiss all things of the bridge: ' + err))
        .finally(() => this.load())
    },
    dismiss(thing) {
      this.requestDismiss(thing.UID)
        .then(() => this.load())
        .catch((err) => f7.dialog.alert('Could not dismiss: ' + err))
    },
    setSilenced(thing, silenced) {
      this.requestSilenced(thing.UID, silenced)
        .then(() => this.load())
        .catch((err) => f7.dialog.alert('Could not change silenced: ' + err))
    }
  }
}
</script>
