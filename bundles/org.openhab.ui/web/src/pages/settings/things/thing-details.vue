<template>
  <f7-page ref="thing-details-page" @page:afterin="onPageAfterIn" @page:beforeout="onPageBeforeOut" class="thing-details-page">
    <f7-navbar no-hairline>
      <oh-nav-content
        :title="pageTitle + dirtyIndicator"
        back-link="Back"
        :editable
        :save-link="`Save${$device.desktop ? ' (Ctrl-S)' : ''}`"
        @save="save()"
        :f7router />
    </f7-navbar>
    <!-- force rerender to properly highlight currentTab === 'channels' if coming from channel config by using ready as key -->
    <f7-toolbar tabbar position="top" :key="ready">
      <f7-link @click="switchTab('thing')" :tab-link-active="currentTab === 'thing' ? true : null" tab-link="#thing"> Thing </f7-link>
      <f7-link
        v-show="!error"
        @click="switchTab('channels')"
        :tab-link-active="currentTab === 'channels' ? true : null"
        tab-link="#channels">
        Channels
      </f7-link>
      <f7-link v-show="!error" @click="switchTab('code')" :tab-link-active="currentTab === 'code' ? true : null" tab-link="#code">
        Code
      </f7-link>
    </f7-toolbar>

    <f7-tabs>
      <f7-tab id="thing" :tab-active="currentTab === 'thing' ? true : null">
        <f7-block v-if="ready && thing?.statusInfo" class="block-narrow" strong>
          <f7-col class="padding-horizontal">
            <div v-show="!error" class="float-right align-items-flex-start align-items-center">
              <f7-link
                v-if="hasStatusHistory"
                class="margin-right-half"
                tooltip="Status history"
                icon-ios="f7:waveform_path_ecg"
                icon-md="f7:waveform_path_ecg"
                icon-aurora="f7:waveform_path_ecg"
                icon-size="32"
                color="gray"
                :href="`/health/things/${encodeURIComponent(thing.UID)}`" />
              <f7-link
                :icon-color="thing?.statusInfo?.statusDetail === 'DISABLED' ? 'orange' : 'gray'"
                :tooltip="(thing?.statusInfo?.statusDetail === 'DISABLED' ? 'Enable' : 'Disable') + ($device.desktop ? ' (Ctrl-D)' : '')"
                icon-ios="f7:pause_circle"
                icon-md="f7:pause_circle"
                icon-aurora="f7:pause_circle"
                icon-size="32"
                color="orange"
                @click="toggleDisabled" />
            </div>
            Status:
            <f7-chip class="margin-left" :text="thing?.statusInfo?.status" :color="thingStatusBadgeColor(thing.statusInfo)" />
            <div>
              <strong>{{ thing?.statusInfo?.statusDetail !== 'NONE' ? thing.statusInfo.statusDetail : '&nbsp;' }}</strong>
              <template v-if="bridgeHasProblem">
                -
                <f7-link :href="'/settings/things/' + thing.bridgeUID"> View Bridge </f7-link>
              </template>
              <template v-else-if="offerInstallBinding">
                - Binding is not installed. <f7-link @click="installBinding"> Install Binding </f7-link>
              </template>
              <template v-else-if="bindingHasErrors"> - Binding is installed but failed to load. Check the logs for errors. </template>
              <div v-if="thingStatusDescription(thing.statusInfo)" v-html="thingStatusDescription(thing.statusInfo)" />
            </div>
          </f7-col>
        </f7-block>
        <!-- skeletons for not ready -->
        <f7-block v-else class="block-narrow skeleton-text skeleton-effect-blink" strong v-deferred>
          <f7-col class="padding-horizontal">
            ______:
            <f7-chip class="margin-left" text="________" />
            <div>
              <strong>____ _______</strong>
              <br />
            </div>
          </f7-col>
        </f7-block>

        <f7-block v-if="ready && !error" class="block-narrow no-margin-bottom">
          <f7-col>
            <thing-general-settings :thing="thing" :thing-type="thingType" :ready="true" :read-only="!editable" />
            <not-editable-notice v-if="!editable" subject="Thing" />

            <group-box v-if="thingType && thingType.UID" title="Information">
              <f7-list accordion>
                <f7-list-item v-if="thingType" accordion-item title="Thing Type" :after="thingType.label">
                  <f7-accordion-content class="thing-type-description">
                    <div class="margin" v-html="thingType?.description" />
                  </f7-accordion-content>
                </f7-list-item>
                <f7-list-item v-else title="Missing Thing-Type (is the binding installed?)" :after="thing.thingTypeUID" text-color="red" />
                <f7-list-item
                  v-if="thing && Object.keys(thing.properties).length > 0"
                  accordion-item
                  title="Thing Properties"
                  :badge="Object.keys(thing.properties).length">
                  <f7-accordion-content>
                    <f7-list>
                      <f7-list-item
                        v-for="(value, key) in thing.properties"
                        class="thing-property"
                        :key="key"
                        @click="showFullPropertyIfTruncated(key, value)">
                        <template #title>
                          <div class="item-title-content">
                            <span :ref="'titleSpan-' + key">{{ key }}</span>
                          </div>
                        </template>
                        <template #after>
                          <div class="item-after-content">
                            <span :ref="'valueSpan-' + key">{{ value }}</span>
                            <f7-icon
                              v-if="isTruncated(key, 'title') || isTruncated(key, 'value')"
                              f7="info_circle"
                              size="16"
                              class="truncation-icon" />
                          </div>
                        </template>
                      </f7-list-item>
                    </f7-list>
                  </f7-accordion-content>
                </f7-list-item>
                <f7-list-item
                  v-if="thing.firmwareStatus"
                  accordion-item
                  title="Firmware"
                  :badge="firmwares.length"
                  :badge-color="thing.firmwareStatus.status === 'UPDATE_EXECUTABLE' ? 'green' : 'gray'">
                  <f7-accordion-content>
                    <f7-list>
                      <f7-list-item class="thing-property" title="Status" :after="firmwareStatusText" />
                      <f7-list-item class="thing-property" title="Current Version" :after="thing.properties.firmwareVersion" />
                      <f7-list-item
                        v-for="firmware in firmwares"
                        class="thing-property"
                        :key="firmware.version"
                        header="Version"
                        :title="firmware.version"
                        :after="firmware.description"
                        :footer="firmware.changelog">
                        <div class="item-after">
                          <f7-badge
                            :color="
                              firmware.version === thing.properties.firmwareVersion
                                ? 'gray'
                                : firmware.version > thing.properties.firmwareVersion
                                  ? 'green'
                                  : 'red'
                            ">
                            {{
                              compareVersions(firmware.version, thing.properties.firmwareVersion) === 0
                                ? 'Current Version'
                                : compareVersions(firmware.version, thing.properties.firmwareVersion) > 0
                                  ? 'Upgrade'
                                  : 'Downgrade'
                            }}
                            <f7-link
                              v-if="compareVersions(firmware.version, thing.properties.firmwareVersion) !== 0 && !firmwareUpdating"
                              icon-color="white"
                              :tooltip="
                                compareVersions(firmware.version, thing.properties.firmwareVersion) === 1
                                  ? 'Start Upgrade'
                                  : 'Start Downgrade'
                              "
                              style="margin-left: 4px"
                              icon-ios="f7:play_fill"
                              icon-md="f7:play_fill"
                              icon-aurora="f7:play_fill"
                              icon-size="16"
                              @click="startFirmwareUpdate(firmware)" />
                          </f7-badge>
                        </div>
                      </f7-list-item>
                    </f7-list>
                  </f7-accordion-content>
                </f7-list-item>
              </f7-list>
            </group-box>

            <config-sheet
              ref="thingConfiguration"
              :parameter-groups="configDescriptions?.parameterGroups"
              :parameters="filteredConfigParameters"
              :configuration="thing?.configuration"
              :status="configStatusInfo"
              :set-empty-config-as-null="true"
              :read-only="!editable"
              :f7router />

            <!-- Thing Actions & UI Actions -->
            <group-box
              v-if="thingActions?.length > 0 || thingType?.UID?.startsWith('zwave:') || hasMatterThreadProperties"
              title="Actions"
              full-width>
              <template v-if="advancedThingActionsCount">
                <label class="advanced-label">
                  <f7-checkbox v-model:checked="showAdvancedThingActions" />
                  Show advanced
                  <f7-badge
                    v-if="advancedThingActionsCount"
                    style="margin-left: 2px"
                    color="theme-alt"
                    class="count-badge"
                    tooltip="Advanced/Expert Thing actions">
                    {{ advancedThingActionsCount }}
                  </f7-badge>
                </label>
              </template>
              <f7-list class="margin-top" media-list>
                <f7-list-item
                  v-if="thingType?.UID?.startsWith('zwave:')"
                  title="View Z-Wave Network Map"
                  link=""
                  @click="openNetworkPopup('zwave')" />
                <f7-list-item
                  v-if="hasMatterThreadProperties"
                  title="View Thread Network Map"
                  link=""
                  @click="openNetworkPopup('thread')" />
                <f7-list-item
                  v-for="action in filteredThingActions"
                  :key="action.name"
                  :title="action.label"
                  :footer="action.description"
                  link=""
                  @click="doThingAction(action)" />
              </f7-list>
            </group-box>
          </f7-col>
        </f7-block>
        <!-- skeletons for not ready -->
        <f7-block v-else-if="!error" class="block-narrow skeleton-text skeleton-effect-blink" v-deferred>
          <f7-col>
            <thing-general-settings :thing="{}" :thing-type="{}" :ready="false" />
            <f7-block-title medium> ____ _______ </f7-block-title>
            <div class="margin-left">____ ____ ____ _____ ___ __ ____ __ ________ __ ____ ___ ____</div>
          </f7-col>
        </f7-block>

        <!-- Config Actions (DEPRECATED) -->
        <div v-if="ready && !error">
          <f7-block v-for="actionGroup in configActionsByGroup" class="block-narrow" :key="actionGroup.group.name">
            <f7-col>
              <f7-block-title class="parameter-group-title">
                {{ actionGroup.group.label }}
              </f7-block-title>
              <f7-block-footer v-if="actionGroup.group.description" class="param-description">
                <div v-html="actionGroup.group.description" />
              </f7-block-footer>
              <f7-list>
                <f7-list-button
                  v-for="action in actionGroup.actions"
                  :color="action.verify ? 'yellow' : 'theme-alt'"
                  :key="action.name"
                  :title="action.label"
                  @click="action.execute()" />
              </f7-list>
            </f7-col>
          </f7-block>
        </div>

        <f7-block v-if="ready" class="block-narrow no-margin-top">
          <f7-col>
            <group-box>
              <f7-list>
                <f7-list-button v-if="offerInstallBinding" color="theme-alt" title="Install Binding" @click="installBinding" />
                <f7-list-button v-if="!error" color="theme-alt" title="Duplicate Thing" @click="duplicateThing" />
                <f7-list-button
                  v-if="!error"
                  color="theme-alt"
                  title="Copy File Definition"
                  @click="copyFileDefinitionToClipboard(ObjectType.THING, [thingId])" />
                <f7-list-button v-if="editable" color="red" title="Remove Thing" @click="deleteThing" />
              </f7-list>
            </group-box>
          </f7-col>
        </f7-block>
      </f7-tab>

      <f7-tab id="channels" :disabled="!thingType?.channels ? true : null" :tab-active="currentTab === 'channels' ? true : null">
        <f7-block v-if="currentTab === 'channels'" class="block-narrow">
          <channel-list
            :thingType="thingType"
            :thing="thing"
            :channelTypes="channelTypes"
            @channels-updated="onChannelsUpdated"
            :context="context"
            :f7router />
          <f7-col v-if="isExtensible || thing.channels.length > 0">
            <group-box>
              <f7-list>
                <f7-list-button
                  v-if="isExtensible && editable"
                  class="searchbar-ignore"
                  color="theme-alt"
                  title="Add Channel"
                  @click="addChannel()" />
                <f7-list-button class="searchbar-ignore" color="theme-alt" title="Add Equipment to Model" @click="addToModel(true)" />
                <f7-list-button class="searchbar-ignore" color="theme-alt" title="Add Points to Model" @click="addToModel(false)" />
                <f7-list-button
                  v-if="hasLinkedItems"
                  class="searchbar-ignore"
                  color="red"
                  title="Unlink all Items"
                  @click="unlinkAll(false)" />
                <f7-list-button
                  v-if="hasLinkedItems"
                  class="searchbar-ignore"
                  color="red"
                  title="Unlink and Remove all Items"
                  @click="unlinkAll(true)" />
              </f7-list>
            </group-box>
          </f7-col>
        </f7-block>
      </f7-tab>

      <f7-tab v-if="thing" id="code" :tab-active="currentTab === 'code' ? true : null">
        <!-- v-if="ready" ensures that thingType and channelTypes are populated -->
        <code-editor
          v-if="ready"
          ref="codeEditor"
          object-type="things"
          :object="thing"
          :object-id="thing.UID"
          :read-only="!editable"
          read-only-msg="This Thing is not editable because it has been provisioned from a file."
          :hint-context="{ thingType: thingType, channelTypes: channelTypes }"
          @save="save()"
          @parsed="updateThing"
          @changed="onCodeChanged" />
      </f7-tab>
    </f7-tabs>
  </f7-page>
</template>

<style lang="stylus">
.md .code-popup
  margin-bottom 0 !important

.ios .code-popup
  margin-bottom 44px !important

p.action-description
  margin-top: 0
  font-size: 80%
  color: var(--f7-block-footer-text-color)

.code-popup
  width 100%
  position fixed
  bottom 0 !important
  top var(--f7-toolbar-height) !important
  background-color white !important
  border-top 2px solid #555

  code
    max-height 50% !important
    overflow-y auto !important

.thing-details-page
  .page-content
    overflow-x hidden

  .thing-type-description
    h1
      font-size 16px
    h2
      font-size 12px
    h3
      font-size 11px

  .thing-property
    .item-after
      max-width 50%

      span
        max-width 100%
        overflow hidden
        text-overflow ellipsis

  .item-title-content, .item-after-content
    display flex
    align-items center
    overflow hidden
    width 100%

    span
      overflow hidden
      text-overflow ellipsis
      white-space nowrap
      flex-shrink 1
      min-width 0

  .truncation-icon
    margin-left 4px
    flex-shrink 0
    color var(--f7-text-color-secondary)

  .advanced-actions-toggle
    text-align right
    font-size var(--f7-toolbar-font-size)
    font-weight normal
    .advanced-actions-label
      cursor pointer
</style>

<script>
import { nextTick, defineAsyncComponent } from 'vue'
import { f7 } from 'framework7-vue'
import { useStatesStore } from '@/js/stores/useStatesStore'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

import cloneDeep from 'lodash/cloneDeep'
import fastDeepEqual from 'fast-deep-equal/es6'
import groupBy from 'lodash/groupBy'
import map from 'lodash/map'

import ConfigSheet from '@/components/config/config-sheet.vue'

import ChannelList from '@/components/thing/channel-list.vue'
import ThingGeneralSettings from '@/components/thing/thing-general-settings.vue'
import NotEditableNotice from '@/components/util/not-editable-notice.vue'

import NetworkPopup from '@/pages/settings/things/network/network-popup.vue'

import AddChannelPage from '@/pages/settings/things/channel/channel-add.vue'
import AddFromThingPage from '@/pages/settings/model/add-from-thing.vue'

import { thingStatusBadgeColor, thingStatusDescription } from '@/components/thing/thing-helpers'

import ThingActionPopup from '@/pages/settings/things/thing-action-popup.vue'
import FileDefinition from '@/pages/settings/file-definition-mixin'
import { useThingEditStore } from '@/js/stores/useThingEditStore.ts'
import { mapState } from 'pinia'

import { useDirty } from '@/pages/useDirty'

import * as api from '@/api'
import { showToast } from '@/js/dialog-promises'

export default {
  mixins: [FileDefinition],
  components: {
    ConfigSheet,
    ChannelList,
    ThingGeneralSettings,
    NotEditableNotice,
    CodeEditor: defineAsyncComponent(() => import(/* webpackChunkName: "code-editor" */ '@/components/config/controls/code-editor.vue'))
  },
  props: {
    thingId: String,
    f7router: Object
  },
  setup(props) {
    const { dirty, dirtyIndicator } = useDirty('thing-details-page')

    return {
      dirty,
      dirtyIndicator,
      thingStatusBadgeColor,
      thingStatusDescription
    }
  },
  data() {
    return {
      ready: false,
      error: false,
      codeDirty: false,
      currentTab: 'thing',
      showAdvancedThingActions: false,
      transferProgress: 0,
      transferStep: '',
      /**
       * @deprecated
       */
      configActionsByGroup: [],
      eventSource: null,
      propertyTruncation: {}
    }
  },
  computed: {
    pageTitle() {
      return this.thing?.label || this.thing?.UID || ''
    },
    context() {
      return {
        store: useStatesStore().trackedItems
      }
    },
    /**
     * Check if this is a Matter Thread device with Thread diagnostics properties
     */
    hasMatterThreadProperties() {
      if (!this.thing?.UID?.startsWith('matter:node')) return false
      if (!this.thing?.properties) return false
      // Check for Thread network diagnostics properties
      return Object.keys(this.thing.properties).some(
        (key) => key.startsWith('ThreadNetworkDiagnostics-') || key.startsWith('ThreadBorderRouterManagement-')
      )
    },
    /**
     * Returns config parameters with deprecated action parameters filtered out.
     * Action parameters are BOOLEAN parameters in groups with context='actions' or (name='actions' AND label='Actions').
     * @deprecated Can be removed once all bindings have migrated from config actions to real Thing actions.
     */
    filteredConfigParameters() {
      if (!this.configDescriptions?.parameters || !this.configDescriptions?.parameterGroups) {
        return this.configDescriptions?.parameters || []
      }
      // Find action groups: first by context, then fall back to name+label heuristic
      let actionGroupNames = this.configDescriptions.parameterGroups.filter((pg) => pg.context === 'actions').map((pg) => pg.name)
      if (actionGroupNames.length === 0) {
        actionGroupNames = this.configDescriptions.parameterGroups
          .filter((pg) => pg.name === 'actions' && pg.label === 'Actions')
          .map((pg) => pg.name)
      }
      // Filter out BOOLEAN parameters in action groups (these are rendered as action buttons instead)
      return this.configDescriptions.parameters.filter((p) => !(actionGroupNames.includes(p.groupName) && p.type === 'BOOLEAN'))
    },
    advancedThingActionsCount() {
      return this.thingActions && Array.isArray(this.thingActions) ? this.thingActions.filter((a) => a.visibility === 'EXPERT').length : 0
    },
    filteredThingActions() {
      if (this.showAdvancedThingActions) return this.thingActions ?? []
      return this.thingActions?.filter((a) => a.visibility !== 'EXPERT') ?? []
    },
    firmwareStatusText() {
      if (this.firmwareUpdating) {
        switch (this.transferStep) {
          case 'WAITING':
            return 'Waiting to start update'
          case 'DOWNLOADING':
            return 'Downloading firmware from provider'
          case 'TRANSFERRING':
            return 'Transfer in progress ' + this.transferProgress + '% complete'
          case 'UPDATING':
            return 'Updating firmware'
          case 'REBOOTING':
            return 'Rebooting device'
          default:
            return 'Unknown - ' + this.transferStep
        }
      }

      switch (this.thing.firmwareStatus.status) {
        case 'UP_TO_DATE':
          return 'Up to date'
        case 'UPDATE_AVAILABLE':
          return 'Update Available'
        case 'UPDATE_EXECUTABLE':
          return 'Update Executable'
        default:
          return 'Unknown'
      }
    },
    firmwareUpdating() {
      return this.thing.statusInfo.status === 'OFFLINE' && this.thing.statusInfo.statusDetail === 'FIRMWARE_UPDATING'
    },
    hasStatusHistory() {
      return !!useRuntimeStore().apiEndpoint('health')
    },
    bridgeHasProblem() {
      return this.thing && this.thing.bridgeUID && ['BRIDGE_OFFLINE', 'BRIDGE_UNINITIALIZED'].includes(this.thing.statusInfo?.statusDetail)
    },
    ...mapState(useThingEditStore, [
      'configDirty',
      'thingDirty',
      'thing',
      'thingType',
      'channelTypes',
      'configDescriptions',
      'configStatusInfo',
      'thingActions',
      'firmwares',
      'editable',
      'isExtensible',
      'hasLinkedItems',
      'offerInstallBinding',
      'bindingHasErrors'
    ])
  },
  watch: {
    configDirty: function () {
      this.dirty = this.configDirty || this.thingDirty || this.codeDirty
    },
    thingDirty: function () {
      this.dirty = this.configDirty || this.thingDirty || this.codeDirty
    },
    codeDirty: function () {
      this.dirty = this.configDirty || this.thingDirty || this.codeDirty
    },
    'thing.properties': {
      handler() {
        this.checkPropertyTruncation()
      },
      deep: true
    }
  },
  methods: {
    onPageAfterIn(event) {
      useStatesStore().startTrackingStates()
      if (window) {
        window.addEventListener('keydown', this.keyDown)
      }
      // When coming back from the channel add/edit page with a change, use the data from the store
      if (event.pageFrom?.name?.indexOf('channel') >= 0) {
        this.currentTab = 'channels'
        if (!this.eventSource) this.startEventSource()
        nextTick(() => {
          this.ready = true
        })
      } else {
        this.load()
      }
    },
    onPageBeforeOut(event) {
      useStatesStore().stopTrackingStates()
      this.stopEventSource()
      if (window) {
        window.removeEventListener('keydown', this.keyDown)
      }
    },
    switchTab(newTab) {
      if (this.currentTab === newTab) return

      // We can't prevent the tab switch here. Instead, we'll switch back if parsing fails
      this.currentTab = newTab

      if (newTab === 'code') {
        this.$refs.codeEditor.generateCode()
      } else if (this.codeDirty) {
        this.$refs.codeEditor.parseCode(
          () => {
            this.codeDirty = false
          },
          () => {
            this.currentTab = 'code'
            f7.tab.show('#code')
          }
        )
      }
    },
    onCodeChanged(codeDirty) {
      this.codeDirty = codeDirty
    },
    /**
     * Load required data from the REST API.
     * @param {boolean} [stay=false] stay ready: do not reset ready state, only reload data
     */
    load(stay = false) {
      if (!stay) {
        this.ready = false
      }
      this.error = false

      const loadingFinished = (success) => {
        if (!success) {
          this.error = true
          nextTick(() => {
            this.ready = true
          })
          return
        }

        if (this.configDescription) {
          // gather actions (rendered as buttons at the bottom)
          this.configActionsByGroup = this.getBindingActions(this.configDescriptions)
        }

        if (!this.eventSource) this.startEventSource()

        nextTick(() => {
          this.ready = true
          this.checkPropertyTruncation()
        })
      }

      useThingEditStore().load(this.thingId, loadingFinished)
    },
    /**
     * @deprecated to be removed once all Things that use config actions use real Thing actions instead
     */
    getBindingActions(configDescriptionsResponse) {
      if (!configDescriptionsResponse?.parameterGroups || !configDescriptionsResponse?.parameters) {
        return []
      }
      // Returns an array of parameters which qualify as "actions", grouped by the paramGroup. The actions themselves are enriched by execute() method
      let actionContextGroups = configDescriptionsResponse.parameterGroups.filter((pg) => pg.context === 'actions')
      if (actionContextGroups.length === 0) {
        // No match by context, fall back to heuristic match by group name and label
        actionContextGroups = configDescriptionsResponse.parameterGroups.filter((pg) => pg.name === 'actions' && pg.label === 'Actions')
      }
      let bindingActions = configDescriptionsResponse.parameters.filter(
        (p) => actionContextGroups.map((acg) => acg.name).includes(p.groupName) && p.type === 'BOOLEAN'
      )

      return map(groupBy(bindingActions, 'groupName'), (gActions, gName) => {
        return {
          group: configDescriptionsResponse.parameterGroups.find((pg) => pg.name === gName),
          actions: map(gActions, (a) => {
            return { ...a, execute: () => this.doConfigAction(a) }
          })
        }
      })
    },
    save(saveThing) {
      if (!this.ready || !this.editable) return

      if (this.currentTab === 'code' && this.codeDirty) {
        this.$refs.codeEditor.parseCode(() => {
          this.codeDirty = false
          useThingEditStore().save(saveThing)
          this.$refs.codeEditor.generateCode()
        })
        return
      }

      if (this.$refs.thingConfiguration && !this.$refs.thingConfiguration.isValid()) {
        f7.dialog.alert('Please review the configuration and correct validation errors')
        return
      }

      useThingEditStore().save(saveThing)
    },
    doThingAction(action) {
      const popup = {
        component: ThingActionPopup
      }
      this.f7router.navigate(
        {
          url: 'thing-action',
          route: {
            path: 'thing-action',
            options: {
              browserHistory: false
            },
            popup
          }
        },
        {
          props: {
            thingUID: this.thingId,
            action
          }
        }
      )
    },
    doConfigAction(action) {
      if (action.type !== 'BOOLEAN') {
        console.warn('Invalid action type', action)
        return
      }
      let prompt = action.label ? `${action.label}?` : `Do you want to perform ${action.name} action?`
      if (action.description) {
        prompt += `<p class="action-description">${action.description}</p>`
      }
      if (action.verify) {
        prompt +=
          '<p><small><strong class="text-color-yellow"><i class="f7-icons">exclamationmark_triangle</i>WARNING:</strong>&nbsp;This action may be dangerous!</small></p>'
      }
      f7.dialog.confirm(prompt, this.thing.label, () => {
        // Make sure Vue reactivity notices the change
        this.thing.configuration = {
          ...this.thing.configuration,
          [action.name]: true
        }
        // Vue reactivity is too slow to recognize config change before the API call, manually mark the config dirty
        this.configDirty = true
        this.save()
      })
    },
    openNetworkPopup(networkType) {
      const popup = {
        component: NetworkPopup
      }
      this.f7router.navigate(
        {
          url: `${networkType}-network`,
          route: {
            path: `${networkType}-network`,
            options: {
              browserHistory: false
            },
            popup
          }
        },
        {
          props: {
            bridgeUID: this.thing.bridgeUID || this.thing.UID,
            thingUID: this.thing.UID,
            networkType
          }
        }
      )
    },
    duplicateThing() {
      let thingClone = cloneDeep(this.thing)
      this.f7router.navigate(
        {
          url: '/settings/things/duplicate'
        },
        {
          props: {
            thingTypeId: this.thing.thingTypeUID,
            thingCopy: thingClone
          }
        }
      )
    },
    deleteThing() {
      let url

      const force = this.thing.statusInfo.status === 'REMOVING'
      const message = force
        ? `${this.thing.label || this.thing.UID} is currently being removed but the binding has not confirmed it has finished the operation yet. Would you like to force its removal? Warning: this could cause stability issues with the binding!`
        : `Are you sure you want to delete ${this.thing.label || this.thing.UID}?`

      f7.dialog.confirm(message, 'Delete Thing', () => {
        api
          .removeThingById({ thingUID: this.thingId, force })
          .then(() => {
            this.dirty = this.configDirty = this.thingDirty = this.codeDirty = false
            this.f7router.back('/settings/things/', { force: true })
          })
          .catch((error) => {
            f7.dialog.alert('Error while deleting the Thing: ' + error.message)
          })
      })
    },
    installBinding() {
      this.f7router.navigate(
        {
          url: '/addons/binding/'
        },
        {
          props: {
            searchFor: this.thing.UID.split(':')[0],
            backLinkUrl: this.f7router.currentRoute.url
          }
        }
      )
    },
    toggleDisabled() {
      const enable = this.thing.statusInfo.statusDetail === 'DISABLED'
      api
        .enableThing({ thingUID: this.thingId, body: enable.toString() })
        .then((data) => {
          showToast(enable ? 'Thing enabled' : 'Thing disabled')
        })
        .catch((err) => {
          showToast('Error while disabling or enabling: ' + err)
        })
    },
    keyDown(ev) {
      if ((ev.ctrlKey || ev.metaKey) && !(ev.altKey || ev.shiftKey)) {
        switch (ev.keyCode) {
          case 68:
            this.toggleDisabled()
            ev.stopPropagation()
            ev.preventDefault()
            break
          case 83:
            this.save()
            ev.stopPropagation()
            ev.preventDefault()
            break
        }
      }
    },
    addChannel() {
      const self = this
      this.f7router.navigate(
        {
          url: 'channels/new',
          route: {
            component: AddChannelPage,
            path: 'channels/new',
            options: {
              browserHistory: false
            },
            context: {
              operation: 'add-channel'
            },
            on: {
              pageAfterOut(event, page) {
                const context = page.route.route.context
                const finalChannel = context.finalChannel
                if (finalChannel) {
                  self.thing.channels.push(finalChannel)
                  self.save()
                  self.onChannelsUpdated(true)
                } else {
                  self.onChannelsUpdated(false)
                }
              }
            }
          }
        },
        {
          props: {
            thing: this.thing,
            thingType: this.thingType
          }
        }
      )
    },
    addToModel(createEquipment) {
      this.f7router.navigate(
        {
          url: 'add-to-model',
          route: {
            component: AddFromThingPage,
            path: 'add-to-model',
            options: {
              browserHistory: false
            },
            props: {},
            on: {
              pageAfterOut(event, page) {}
            }
          }
        },
        {
          props: {
            thingId: this.thing.UID,
            createEquipment
          }
        }
      )
    },
    onChannelsUpdated(save) {
      if (save) this.save(true)
      if (!this.eventSource) this.startEventSource()
    },
    unlinkAll(removeItems) {
      const message = removeItems
        ? 'Are you sure you wish to unlink and remove all items currently linked to this thing?'
        : 'Are you sure you wish to unlink all items currently linked to this thing?'
      f7.dialog.confirm(message, 'Unlink all', () => {
        api.getItemLinks().then((data) => {
          let dialog = f7.dialog.progress('Unlinking all items...')
          this.stopEventSource()
          const links = data.filter((l) => l.channelUID.indexOf(this.thingId) === 0)

          const unlinkPromises = links.map((l) => api.unlinkItemFromChannel({ itemName: l.itemName, channelUID: l.channelUID }))
          Promise.all(unlinkPromises)
            .then(() => {
              if (removeItems) {
                dialog.setText('Removing items...')
                const deletePromises = links.map((l) => api.removeItemFromRegistry({ itemName: l.itemName }))
                Promise.all(deletePromises)
                  .then(() => {
                    dialog.close()
                    showToast('All items unlinked and removed')
                    this.load()
                  })
                  .catch((err) => {
                    dialog.close()
                    f7.dialog.alert('Some of the items could not be unlinked: ' + err)
                    console.error('Some of the items could not be unlinked: ' + err)
                    this.load()
                  })
              } else {
                dialog.close()
                showToast('All items unlinked')
                this.load()
              }
            })
            .catch((err) => {
              dialog.close()
              f7.dialog.alert('Some of the items could not be removed: ' + err)
              console.error('Some of the items could not be removed: ' + err)
              this.load()
            })
        })
      })
    },
    startEventSource() {
      if (this.eventSource) this.stopEventSource()
      this.eventSource = this.$oh.sse.connect(
        '/rest/events?topics=openhab/things/*/*,openhab/links/*/*' /* + encodeURIComponent(this.thingId) */,
        null,
        (event) => {
          const topicParts = event.topic.split('/')
          switch (topicParts[1]) {
            case 'things':
              if (topicParts[2] !== this.thingId) return
              switch (topicParts[3]) {
                case 'status':
                  this.thing.statusInfo = JSON.parse(event.payload)
                  break
                case 'removed':
                  showToast('The Thing was deleted')
                  this.f7router.back('/settings/things/', { force: true })
                  break
                case 'updated':
                  console.log('Thing updated according to SSE, reloading')
                  this.load(true)
                  break
                case 'firmware':
                  console.log('event firmware')
                  switch (topicParts[4]) {
                    case 'status':
                      this.load(true)
                      break
                    case 'update':
                      switch (topicParts[5]) {
                        case 'progress':
                          let firmwareProgress = JSON.parse(event.payload)
                          this.transferStep = firmwareProgress.progressStep
                          this.transferProgress = firmwareProgress.progress
                          break
                        case 'result':
                          let firmwareResult = JSON.parse(event.payload)
                          let resultMessage = 'Unknown firmware result'
                          switch (firmwareResult.result) {
                            case 'SUCCESS':
                              resultMessage = 'Firmware update completed successfully'
                              break
                            case 'CANCELED':
                              resultMessage = 'Firmware update cancelled'
                              break
                            case 'ERROR':
                              resultMessage = 'Error during firmware update: ' + firmwareResult.errorMessage
                              break
                            default:
                              break
                          }
                          showToast(resultMessage)
                          this.load(true)
                          break
                      }
                      break
                  }
                  break
                case 'links':
                  // if (topicParts[2].indexOf(this.thingId) < 0) return
                  // console.log('Links updated according to SSE, reloading')
                  // this.ready = false
                  // this.load()
                  break
              }
          }
        }
      )
    },
    stopEventSource() {
      this.$oh.sse.close(this.eventSource)
      this.eventSource = null
    },
    updateThing(updatedThing) {
      const isExtensible = (channel, thingType) => {
        if (!channel || !channel.channelTypeUID) return false
        const bindingId = thingType.UID.split(':')[0]
        return thingType.extensibleChannelTypeIds.map((t) => bindingId + ':' + t).indexOf(channel.channelTypeUID) >= 0
      }

      try {
        if (updatedThing.UID !== this.thing.UID) throw new Error('Changing the thing UID is not supported')
        if (updatedThing.label) this.thing.label = updatedThing.label
        if (updatedThing.location) this.thing.location = updatedThing.location
        if (updatedThing.bridgeUID) this.thing.bridgeUID = updatedThing.bridgeUID

        if (updatedThing.configuration && JSON.stringify(this.thing.configuration) !== JSON.stringify(updatedThing.configuration)) {
          this.thing.configuration = updatedThing.configuration
        }

        if (updatedThing.channels && Array.isArray(updatedThing.channels)) {
          for (const updatedChannel of updatedThing.channels) {
            const existingChannel = this.thing.channels.find((c) => c.id === updatedChannel.id)
            if (existingChannel) {
              if (isExtensible(existingChannel, this.thingType)) {
                if (existingChannel.channelTypeUID) existingChannel.channelTypeUID = updatedChannel.channelTypeUID
                if (existingChannel.label) existingChannel.label = updatedChannel.label
                if (existingChannel.description) existingChannel.description = updatedChannel.description
              }
              if (
                existingChannel.configuration &&
                JSON.stringify(existingChannel.configuration) !== JSON.stringify(updatedChannel.configuration)
              ) {
                existingChannel.configuration = updatedChannel.configuration
              }
            } else {
              if (!updatedChannel.id || !updatedChannel.label || !updatedChannel.channelTypeUID) continue
              const channelType = this.channelTypes.find((ct) => ct.UID === updatedChannel.channelTypeUID)
              if (!channelType) continue
              const newChannel = {
                id: updatedChannel.id,
                label: updatedChannel.label,
                description: updatedChannel.description || undefined,
                uid: this.thing.UID + ':' + updatedChannel.id,
                channelTypeUID: channelType.UID,
                kind: channelType.kind,
                itemType: channelType.itemType,
                linkedItems: [],
                properties: [],
                defaultTags: [],
                configuration: updatedChannel.configuration
              }
              if (!isExtensible(newChannel, this.thingType)) continue
              this.thing.channels.push(newChannel)
            }
          }

          // deleting channels which are not in the updated thing anymore - but only if they are extensible and no items are linked to it
          let existingChannels = [...this.thing.channels]
          for (let i = 0; i < existingChannels.length; i++) {
            const existingChannel = existingChannels[i]
            if (isExtensible(existingChannel, this.thingType)) {
              const foundIdx = updatedThing.channels.findIndex((c) => c.id === existingChannel.id)
              if (foundIdx < 0) {
                if (existingChannel.linkedItems && existingChannel.linkedItems.length > 0) {
                  f7.dialog.alert(`Not removing channel ${existingChannel.id} because there are items linked to it`).open()
                  continue
                }
                this.thing.channels.splice(
                  this.thing.channels.findIndex((c) => c.id === existingChannel.id),
                  1
                )
              }
            }
          }
        }
        return true
      } catch (e) {
        f7.dialog.alert(e).open()
        return false
      }
    },
    checkPropertyTruncation() {
      nextTick(() => {
        const newTruncationStatus = {}
        if (!this.thing || !this.thing.properties || !this.ready) {
          if (Object.keys(this.propertyTruncation).length > 0) {
            this.propertyTruncation = {}
          }
          return
        }

        for (const key in this.thing.properties) {
          const getElement = (refName) => {
            const ref = this.$refs[refName]
            return Array.isArray(ref) ? ref[0] : ref
          }

          const titleSpan = getElement(`titleSpan-${key}`)
          const valueSpan = getElement(`valueSpan-${key}`)

          const titleTruncated = titleSpan ? titleSpan.scrollWidth > titleSpan.offsetWidth : false
          const valueTruncated = valueSpan ? valueSpan.scrollWidth > valueSpan.offsetWidth : false

          if (titleTruncated || valueTruncated) {
            newTruncationStatus[key] = { title: titleTruncated, value: valueTruncated }
          }
        }

        if (!fastDeepEqual(this.propertyTruncation, newTruncationStatus)) {
          this.propertyTruncation = newTruncationStatus
        }
      })
    },

    isTruncated(key, type) {
      return !!(this.propertyTruncation[key] && this.propertyTruncation[key][type])
    },

    showFullProperty(key, value) {
      const dialogContent = `
        <div class="dialog-title" style="margin-bottom: 8px;">${key}</div>
        <pre class="dialog-text" style="font-size: var(--f7-font-size); margin: 0; white-space: pre-wrap; word-wrap: break-word;">${value}</pre>
      `
      const dialog = f7.dialog.create({
        title: 'Property Details',
        content: dialogContent,
        cssClass: 'dialog-wide',
        buttons: [{ text: 'OK' }]
      })
      dialog.open()
    },

    showFullPropertyIfTruncated(key, value) {
      const isTitleTruncated = this.isTruncated(key, 'title')
      const isValueTruncated = this.isTruncated(key, 'value')
      if (isTitleTruncated || isValueTruncated) {
        this.showFullProperty(key, value)
      }
    },

    startFirmwareUpdate(firmware) {
      const version = firmware && firmware.version ? firmware.version : ''
      const message = version
        ? `Are you sure you want to start the firmware update to version "${version}"?\n\n` +
          'This operation may take several minutes and should not be interrupted.'
        : 'Are you sure you want to start the firmware update?\n\n' +
          'This operation may take several minutes and should not be interrupted.'

      f7.dialog.confirm(message, 'Confirm Firmware Update', () => {
        api
          .updateThingFirmware({ thingUID: this.thingId, firmwareVersion: firmware.version })
          .then(() => {
            showToast('Firmware update started')
          })
          .catch((err) => {
            showToast('Error starting firmware update: ' + err)
          })
      })
    },

    compareVersions(v1, v2) {
      const a = (v1 || '').split('.').map((p) => Number(p) || 0)
      const b = (v2 || '').split('.').map((p) => Number(p) || 0)
      const len = Math.max(a.length, b.length)
      for (let i = 0; i < len; i++) {
        const na = a[i] ?? 0
        const nb = b[i] ?? 0
        if (na > nb) return 1
        if (na < nb) return -1
      }
      return 0
    }
  },
  mounted() {
    this.checkPropertyTruncation()
    console.log('advancedThingActionsCount', this.advancedThingActionsCount)
  },
  updated() {
    this.checkPropertyTruncation()
  }
}
</script>
