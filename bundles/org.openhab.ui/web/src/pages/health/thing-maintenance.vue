<template>
  <f7-page @page:afterin="load">
    <f7-navbar>
      <oh-nav-content title="Maintenance Windows" back-link="Thing Status" back-link-url="/health/things/" :f7router>
        <template #right>
          <f7-link icon-ios="f7:plus" icon-md="material:add" icon-aurora="f7:plus" :text="!theme.md ? 'Add' : ''" @click="edit(null)" />
        </template>
      </oh-nav-content>
    </f7-navbar>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-footer class="padding-horizontal">
          Periods in which thing status changes are expected, e.g. because of an upstream service window or a nightly router reboot. They
          apply to all things: an outage that starts in a maintenance window and ends within it is not counted. If a thing is still not
          online when the window ends, the outage is counted from the end of the window. Windows also apply to the status history that is
          already recorded.
        </f7-block-footer>
        <f7-list v-if="!ready" media-list>
          <f7-list-item v-for="n in 3" :key="n" media-item class="skeleton-text skeleton-effect-blink" title="Label" subtitle="When" />
        </f7-list>
        <f7-list v-else-if="windows.length" media-list>
          <f7-list-item
            v-for="window in windows"
            :key="window.id"
            media-item
            link
            swipeout
            :title="window.label"
            :subtitle="describe(window)"
            :after="window.type === 'ONCE' ? 'Once' : 'Recurring'"
            @click="edit(window)">
            <f7-swipeout-actions right>
              <f7-swipeout-button delete confirm-text="Remove this maintenance window?" @swipeout:deleted="remove(window)">
                Delete
              </f7-swipeout-button>
            </f7-swipeout-actions>
          </f7-list-item>
        </f7-list>
        <f7-block-footer v-else class="padding"> No maintenance windows are defined. </f7-block-footer>
      </f7-col>
    </f7-block>

    <f7-popup v-model:opened="editing" class="maintenance-window-popup" @popup:closed="form = null">
      <f7-page v-if="form">
        <f7-navbar :title="form.id ? 'Edit Maintenance Window' : 'Add Maintenance Window'">
          <f7-nav-left>
            <f7-link popup-close>Cancel</f7-link>
          </f7-nav-left>
          <f7-nav-right>
            <f7-link :class="{ disabled: !!validationError }" @click="save">Save</f7-link>
          </f7-nav-right>
        </f7-navbar>
        <div class="maintenance-window-form">
          <f7-list>
            <f7-list-input
              label="Label"
              type="text"
              placeholder="e.g. Router reboot"
              :value="form.label"
              @input="form.label = $event.target.value"
              clear-button />
          </f7-list>
          <div class="padding-horizontal margin-top">
            <f7-segmented strong>
              <f7-button :active="form.type === 'RECURRING'" @click="form.type = 'RECURRING'">Recurring</f7-button>
              <f7-button :active="form.type === 'ONCE'" @click="form.type = 'ONCE'">Once</f7-button>
            </f7-segmented>
          </div>
          <template v-if="form.type === 'RECURRING'">
            <f7-block-title>Days</f7-block-title>
            <div class="padding-horizontal maintenance-days">
              <f7-button
                v-for="day in WEEKDAYS"
                :key="day"
                small
                round
                :fill="form.days.includes(day)"
                :outline="!form.days.includes(day)"
                @click="toggleDay(day)">
                {{ weekdayName(day, locale) }}
              </f7-button>
            </div>
            <f7-block-footer class="padding-horizontal">No day selected means every day.</f7-block-footer>
            <f7-list>
              <f7-list-input label="Starts at" type="time" :value="form.time" @input="form.time = $event.target.value" />
              <f7-list-input
                label="Duration (minutes)"
                type="number"
                min="1"
                max="1440"
                :value="form.durationMinutes"
                @input="form.durationMinutes = Number($event.target.value)" />
            </f7-list>
            <f7-block-footer class="padding-horizontal">The start time is in the time zone of the openHAB server.</f7-block-footer>
          </template>
          <f7-list v-else>
            <f7-list-input label="Start" type="datetime-local" :value="form.start" @input="form.start = $event.target.value" />
            <f7-list-input label="End" type="datetime-local" :value="form.end" @input="form.end = $event.target.value" />
          </f7-list>
          <f7-block-footer v-if="validationError" class="padding-horizontal text-color-red">{{ validationError }}</f7-block-footer>
          <f7-list v-if="form.id">
            <f7-list-button color="red" @click="removeEdited">Remove Maintenance Window</f7-list-button>
          </f7-list>
        </div>
      </f7-page>
    </f7-popup>
  </f7-page>
</template>

<style lang="stylus">
.maintenance-window-form
  max-width 600px
  margin 0 auto
.maintenance-days
  display flex
  flex-wrap wrap
  gap 6px
  .button
    width auto
    min-width 52px
</style>

<script>
import { f7, theme } from 'framework7-vue'
import dayjs from 'dayjs'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { WEEKDAYS, describeMaintenanceWindow, weekdayName } from '@/pages/health/thing-health'

const DATETIME_LOCAL = 'YYYY-MM-DDTHH:mm'

export default {
  props: {
    f7router: Object
  },
  setup() {
    return { theme, WEEKDAYS, weekdayName }
  },
  data() {
    return {
      ready: false,
      windows: [],
      editing: false,
      form: null
    }
  },
  computed: {
    locale() {
      return useRuntimeStore().locale
    },
    validationError() {
      const form = this.form
      if (!form) return null
      if (!form.label.trim()) return 'Enter a label.'
      if (form.type === 'RECURRING') {
        if (!form.time) return 'Enter the start time.'
        if (!(form.durationMinutes >= 1 && form.durationMinutes <= 1440)) return 'The duration must be between 1 and 1440 minutes.'
      } else {
        if (!form.start || !form.end) return 'Enter the start and the end.'
        if (!dayjs(form.end).isAfter(dayjs(form.start))) return 'The end must be after the start.'
      }
      return null
    }
  },
  methods: {
    load() {
      return this.$oh.api.get('/rest/things/health/maintenance').then((data) => {
        this.windows = data
        this.ready = true
      })
    },
    describe(window) {
      return describeMaintenanceWindow(window, this.locale)
    },
    edit(window) {
      const now = dayjs().startOf('hour')
      this.form = {
        id: window?.id,
        label: window?.label || '',
        type: window?.type || 'RECURRING',
        days: [...(window?.days || [])],
        time: (window?.time || '03:00').substring(0, 5),
        durationMinutes: window?.duration ? Math.round(window.duration / 60000) : 15,
        start: dayjs(window?.start ?? now.add(1, 'hour')).format(DATETIME_LOCAL),
        end: dayjs(window?.end ?? now.add(2, 'hour')).format(DATETIME_LOCAL)
      }
      this.editing = true
    },
    toggleDay(day) {
      const days = this.form.days
      this.form.days = days.includes(day) ? days.filter((d) => d !== day) : [...days, day]
    },
    save() {
      if (this.validationError) return
      const form = this.form
      const window = { label: form.label.trim(), type: form.type }
      if (form.type === 'RECURRING') {
        Object.assign(window, {
          days: WEEKDAYS.filter((day) => form.days.includes(day)),
          time: form.time,
          duration: form.durationMinutes * 60000
        })
      } else {
        Object.assign(window, { start: dayjs(form.start).valueOf(), end: dayjs(form.end).valueOf() })
      }
      const request = form.id
        ? this.$oh.api.put(`/rest/things/health/maintenance/${encodeURIComponent(form.id)}`, { ...window, id: form.id })
        : this.$oh.api.post('/rest/things/health/maintenance', window)
      request
        .then(() => {
          this.editing = false
          this.load()
        })
        .catch((err) => f7.dialog.alert('Could not save the maintenance window: ' + err))
    },
    remove(window) {
      return this.$oh.api
        .delete(`/rest/things/health/maintenance/${encodeURIComponent(window.id)}`)
        .catch((err) => f7.dialog.alert('Could not remove the maintenance window: ' + err))
        .finally(() => this.load())
    },
    removeEdited() {
      const window = this.form
      f7.dialog.confirm(`Remove the maintenance window "${window.label}"?`, 'Remove Maintenance Window', () => {
        this.editing = false
        this.remove(window)
      })
    }
  }
}
</script>
