<template>
  <f7-page @page:afterin="onPageAfterIn" @page:beforeout="onPageBeforeOut">
    <f7-navbar>
      <oh-nav-content
        :title="thing ? thing.label || thing.UID : 'Thing Status'"
        back-link="Thing Status"
        back-link-url="/health/things/"
        :f7router />
    </f7-navbar>

    <f7-block v-if="notFound" class="block-narrow">
      <f7-block-footer class="padding-horizontal"> No status history has been recorded for {{ thingUID }}. </f7-block-footer>
    </f7-block>

    <f7-block v-else-if="thing" class="block-narrow">
      <f7-col>
        <f7-list media-list>
          <f7-list-item
            media-item
            :title="thing.label || thing.UID"
            :footer="thing.UID"
            :link="`/settings/things/${encodeURIComponent(thing.UID)}`">
            <template #subtitle>
              {{ thing.statusInfo.description || '' }}
            </template>
            <template #after>
              <f7-badge :color="thingStatusBadgeColor(thing.statusInfo)">
                {{ thingStatusBadgeText(thing.statusInfo) }}
              </f7-badge>
            </template>
          </f7-list-item>
        </f7-list>

        <f7-block-title>Timeline</f7-block-title>
        <div class="card padding-vertical-half">
          <thing-status-timeline :thing :now />
        </div>

        <f7-block-title>Statistics since {{ formatDate(thing.windowStart) }}</f7-block-title>
        <f7-list>
          <f7-list-item
            title="Current status since"
            :after="`${formatDate(thing.statusSince)} (${formatDuration(now - thing.statusSince)})`" />
          <f7-list-item title="Outages caused by the thing" :after="String(thing.ownOutages)" />
          <f7-list-item title="Outages caused by the bridge" :after="String(thing.bridgeOutages)" />
          <f7-list-item title="Availability" :after="availabilityText" />
          <f7-list-item title="Average uptime" :after="formatDuration(thing.averageUptime)" />
          <f7-list-item title="Average outage" :after="formatDuration(thing.averageOutageDuration)" />
          <f7-list-item title="Longest outage" :after="thing.longestOutage ? formatDuration(thing.longestOutage.duration) : '-'" />
          <f7-list-item
            title="Outages since tracking started"
            :after="`${thing.ownOutagesTotal} own, ${thing.bridgeOutagesTotal} bridge`" />
          <f7-list-item v-if="thing.dismissedAt" title="Last dismissed" :after="formatDate(thing.dismissedAt)" />
        </f7-list>

        <f7-block>
          <div class="health-actions">
            <!-- not disabled, as a disabled button does not show its tooltip -->
            <f7-button
              small
              fill
              color="blue"
              :class="{ 'health-button-inactive': !hasUnacknowledged }"
              :tooltip="dismissTooltip"
              @click="dismiss">
              Dismiss
            </f7-button>
            <f7-button small fill color="orange" :tooltip="silenceTooltip" @click="setSilenced(!thing.silenced)">
              {{ thing.silenced ? 'Unsilence' : 'Silence' }}
            </f7-button>
          </div>
          <f7-block-footer v-if="thing.bridgeSilenced">
            The bridge of this thing is silenced, so outages caused by it are not reported.
          </f7-block-footer>
        </f7-block>

        <f7-block-title>Outages ({{ outages.length }})</f7-block-title>
        <f7-list v-if="outages.length" media-list>
          <f7-list-item
            v-for="outage in outages"
            :key="outage.start"
            :title="formatDate(outage.start)"
            :subtitle="outage.end ? `Ended ${formatDate(outage.end)}` : 'Ongoing'"
            :after="formatDuration(outage.duration)">
            <template #footer>
              {{ outageText(outage) }}
            </template>
          </f7-list-item>
        </f7-list>
        <f7-block-footer v-else class="padding-horizontal"> No outages in this period. </f7-block-footer>

        <f7-block-title>Status changes ({{ transitions.length }})</f7-block-title>
        <div class="data-table card thing-status-transitions">
          <table>
            <thead>
              <tr>
                <th class="label-cell">Time</th>
                <th class="label-cell">From</th>
                <th class="label-cell">To</th>
                <th class="numeric-cell nowrap">
                  Duration
                  <f7-icon f7="info_circle" size="14" tooltip="Time spent in the To status until the next change, or until now" />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(transition, index) in transitions" :key="index">
                <td class="label-cell nowrap">{{ formatDate(transition.timestamp, transition.withMilliseconds) }}</td>
                <td v-for="status in [transition.from, transition.to]" :key="status === transition.from ? 'from' : 'to'" class="label-cell">
                  <f7-badge :color="thingStatusBadgeColor(status)">{{ status.status }}</f7-badge>
                  <div v-if="status.statusDetail !== 'NONE'" class="status-detail">{{ status.statusDetail }}</div>
                  <div v-if="status.description" class="status-description">{{ status.description }}</div>
                  <div v-if="status === transition.to && transition.descriptionChanges > 0" class="status-description">
                    Latest: {{ transition.latestDescription || '-' }}
                    <span class="text-color-gray"
                      >({{ formatDate(transition.latestDescriptionAt) }}, changed {{ transition.descriptionChanges }}
                      {{ transition.descriptionChanges === 1 ? 'time' : 'times' }})</span
                    >
                  </div>
                </td>
                <td class="numeric-cell nowrap">{{ formatDuration(transition.duration, 3000) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<style lang="stylus">
.health-actions
  display flex
  gap 8px
  .button
    width auto
    padding 0 16px
.button.health-button-inactive
  opacity 0.55
  cursor default
.thing-status-transitions
  th, td
    padding-left 8px !important
    padding-right 8px !important
  .nowrap
    white-space nowrap
  .status-detail
    font-size 12px
    color var(--f7-list-item-footer-text-color)
    margin-top 2px
  .status-description
    font-size 12px
    margin-top 2px
    max-width 320px
    white-space normal
    overflow-wrap anywhere
</style>

<script>
import { f7 } from 'framework7-vue'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { thingStatusBadgeColor, thingStatusBadgeText } from '@/components/thing/thing-helpers'
import ThingStatusTimeline from '@/pages/health/thing-status-timeline.vue'
import {
  availability,
  formatDuration,
  formatTimestamp,
  needsMilliseconds,
  outageStatus,
  statusText,
  unacknowledgedOutages
} from '@/pages/health/thing-health'

export default {
  components: {
    ThingStatusTimeline
  },
  props: {
    f7router: Object,
    thingUID: String
  },
  setup() {
    return { thingStatusBadgeColor, thingStatusBadgeText, formatDuration }
  },
  data() {
    return {
      thing: null,
      notFound: false,
      now: Date.now(),
      eventSource: null,
      reloadTimer: null
    }
  },
  computed: {
    outages() {
      return [...(this.thing?.outages || [])].reverse()
    },
    transitions() {
      // newest first, with the time spent in each status
      const list = this.thing?.transitions || []
      const timestamps = list.map((transition) => transition.timestamp)
      return list
        .map((transition, index) => ({
          ...transition,
          duration: (index + 1 < list.length ? list[index + 1].timestamp : this.now) - transition.timestamp,
          withMilliseconds: needsMilliseconds(timestamps, index)
        }))
        .reverse()
    },
    availabilityText() {
      const value = availability(this.thing)
      return value === undefined ? '-' : `${value.toFixed(2)} %`
    },
    hasUnacknowledged() {
      return unacknowledgedOutages(this.thing) > 0
    },
    dismissTooltip() {
      return this.hasUnacknowledged
        ? 'Acknowledge the outages of this thing up to now. It is listed as unstable again on its next outage.'
        : 'There are no outages to dismiss.'
    },
    silenceTooltip() {
      return this.thing.silenced
        ? 'Report this thing in the health lists and issue count again.'
        : 'Hide this thing from the health lists and issue count, e.g. because it is known to misbehave. It is still tracked.'
    }
  },
  methods: {
    onPageAfterIn() {
      this.load()
      if (!this.eventSource) {
        this.eventSource = this.$oh.sse.connect(`/rest/events?topics=openhab/things/${this.thingUID}/statuschanged`, null, () => {
          clearTimeout(this.reloadTimer)
          this.reloadTimer = setTimeout(() => this.load(), 500)
        })
      }
    },
    onPageBeforeOut() {
      if (this.eventSource) this.$oh.sse.close(this.eventSource)
      this.eventSource = null
      clearTimeout(this.reloadTimer)
    },
    load() {
      return this.$oh.api
        .get(`/rest/things/health/${encodeURIComponent(this.thingUID)}`)
        .then((data) => {
          this.thing = data
          this.notFound = false
          this.now = Date.now()
        })
        .catch(() => {
          this.thing = null
          this.notFound = true
        })
    },
    outageText(outage) {
      const status = outageStatus(outage, this.thing.transitions || [])
      if (!status) return outage.cause === 'BRIDGE' ? 'Caused by the bridge' : 'Caused by the thing'
      return statusText(status)
    },
    formatDate(millis, withMilliseconds = false) {
      return formatTimestamp(millis, useRuntimeStore().locale, withMilliseconds)
    },
    dismiss() {
      if (!this.hasUnacknowledged) return
      this.$oh.api
        .postPlain(`/rest/things/health/${encodeURIComponent(this.thingUID)}/dismiss`, '')
        .then(() => this.load())
        .catch((err) => f7.dialog.alert('Could not dismiss: ' + err))
    },
    setSilenced(silenced) {
      this.$oh.api
        .putPlain(`/rest/things/health/${encodeURIComponent(this.thingUID)}/silenced`, silenced.toString())
        .then(() => this.load())
        .catch((err) => f7.dialog.alert('Could not change silenced: ' + err))
    }
  }
}
</script>
