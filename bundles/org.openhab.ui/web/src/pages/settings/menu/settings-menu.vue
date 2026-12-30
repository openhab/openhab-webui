<template>
  <f7-page @page:init="onPageInit" @page:afterin="onPageAfterIn" class="page-settings">
    <f7-navbar large>
      <oh-nav-content
        title="Settings"
        :large="true"
        back-link-url="/"
        :f7router
        :actions="
          hostNavbar
            ? []
            : [{ id: 'search', label: 'Search', icon: { name: 'f7:search_strong', md: 'material:search' }, run: enableSearch }]
        " />
      <!-- An expandable searchbar lives in Main UI's own bar, which is hidden when the app draws the bar -->
      <f7-subnavbar v-if="hostNavbar" :inner="false">
        <f7-searchbar
          class="searchbar-demo"
          search-container=".search-list"
          search-in=".item-title"
          @searchbar:search="expandAll"
          :disable-button="!theme.aurora" />
      </f7-subnavbar>
      <f7-searchbar
        v-else
        class="searchbar-demo"
        expandable
        search-container=".search-list"
        search-in=".item-title"
        @searchbar:search="expandAll"
        :disable-button="!theme.aurora" />
    </f7-navbar>

    <f7-block class="block-narrow after-big-title settings-menu">
      <f7-row>
        <f7-col :class="!addonsLoaded || (addonsLoaded && addonsInstalled.length > 0) ? 'settings-col' : ''" width="100" medium="50">
          <group-box v-for="section in settingsNavigationSections" :key="section.id" :title="$t(section.titleKey)">
            <f7-list media-list class="search-list">
              <f7-list-item
                v-for="item in section.items"
                :key="item.id"
                media-item
                :title="$t(item.titleKey)"
                :footer="item.footerKey ? $t(item.footerKey) : undefined"
                :link="item.link"
                :badge="settingsMenuBadge(item)"
                :after="settingsMenuAfter(item)"
                :badge-color="settingsMenuBadgeColor(item)"
                @click="handleSettingsMenuItemClick(item)">
                <template #media>
                  <f7-icon :f7="item.icon" color="gray" />
                </template>
              </f7-list-item>
            </f7-list>
          </group-box>
        </f7-col>
        <f7-col :class="!addonsLoaded || (addonsLoaded && addonsInstalled.length > 0) ? 'settings-col' : ''" width="100" medium="50">
          <group-box v-show="servicesLoaded" :title="$t('settings.groups.system-settings')">
            <f7-list class="search-list no-margin-top">
              <f7-list-item
                v-for="service in systemSettings"
                v-show="!service.hidden"
                :key="service.id"
                :link="'services/' + service.id"
                :title="service.label" />

              <f7-list-button v-if="!expandedTypes.systemSettingsExpanded" color="theme-alt" @click="expand('systemSettingsExpanded')">
                {{ $t('dialogs.showAll') }}
              </f7-list-button>
            </f7-list>
          </group-box>
          <!-- skeleton for not servicesLoaded -->
          <group-box v-if="!servicesLoaded" :title="$t('settings.groups.system-settings')" v-deferred>
            <f7-list>
              <f7-list-item v-for="n in 9" :key="n" :class="`skeleton-text skeleton-effect-blink`" title="Service Label" />
            </f7-list>
          </group-box>
          <div v-show="$f7dim.width < BREAKPOINTS.XL">
            <addon-section
              v-show="addonsLoaded && addonsInstalled.length > 0"
              class="add-on-section"
              :addonsInstalled="addonsInstalled"
              :addonsServices="addonsServices"
              :expanded="expandedTypes.addonsExpanded"
              @expand="expand('addonsExpanded')" />
            <!-- skeleton for not addonsLoaded -->
            <group-box v-if="!addonsLoaded" :title="$t('settings.groups.addon-settings')" v-deferred>
              <f7-list>
                <f7-list-item v-for="n in 4" :key="n" :class="`skeleton-text skeleton-effect-blink`" title="Service Label" />
              </f7-list>
            </group-box>
          </div>
        </f7-col>
        <f7-col v-show="$f7dim.width >= BREAKPOINTS.XL" width="33" class="add-on-col">
          <addon-section
            v-show="addonsLoaded && addonsInstalled.length > 0"
            :addonsInstalled="addonsInstalled"
            :addonsServices="addonsServices"
            :expanded="expandedTypes.addonsExpanded"
            @expand="expand('addonsExpanded')" />
          <!-- skeleton for not addonsLoaded -->
          <group-box v-if="!addonsLoaded" :title="$t('settings.groups.addon-settings')" v-deferred>
            <f7-list>
              <f7-list-item v-for="n in 9" :key="n" :class="`skeleton-text skeleton-effect-blink`" title="Service Label" />
            </f7-list>
          </group-box>
        </f7-col>
      </f7-row>
      <f7-block-footer v-if="$t('home.overview.title') !== 'Overview'" class="margin text-align-center">
        <small>{{ $t('admin.notTranslatedYet') }}</small>
      </f7-block-footer>
    </f7-block>

    <template #fixed>
      <f7-fab v-if="healthCount > 0" position="center-bottom" :text="`Health Issues (${healthCount})`" color="red" href="/health/">
        <f7-icon f7="heart" />
      </f7-fab>
    </template>
  </f7-page>
</template>

<style lang="stylus">
.page-settings
  .navbar.with-searchbar-expandable-enabled
    height calc(var(--f7-searchbar-input-height) + var(--f7-searchbar-inner-padding-left))
    .searchbar
      top calc(0.5 * var(--f7-searchbar-inner-padding-left))

  .list-group
    background var(--f7-list-bg-color, #fff)
    border-radius 16px
    overflow hidden
    margin-bottom 20px

    .list
      margin-bottom 6px
      ul:after
        display none !important
      li:first-child
        padding-top 6px
        border-top 1px solid var(--f7-list-border-color)
</style>

<script>
import { f7, theme } from 'framework7-vue'
import { mapStores, mapWritableState } from 'pinia'

import AddonSection from './addon-section.vue'
import { getAdminMenuPageSections } from '@/js/admin-menu'

import { useComponentsStore } from '@/js/stores/useComponentsStore'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { BREAKPOINTS } from '@/js/constants/breakpoints'
import { hostTakesOver } from '@/js/host-bridge/bridge'

import * as api from '@/api'

export default {
  components: {
    AddonSection
  },
  props: {
    f7router: Object
  },
  setup() {
    return { theme, BREAKPOINTS, hostNavbar: hostTakesOver('navbar') }
  },
  data() {
    return {
      addonsLoaded: false,
      servicesLoaded: false,
      addonsInstalled: [],
      persistenceAddonsInstalled: [],
      addonsServices: [],
      systemServices: [],

      inboxCount: '',
      thingsCount: '',
      itemsCount: '',
      transformationsCount: '',
      sitemapsCount: 0,
      rulesCount: '',
      scenesCount: '',
      scriptsCount: '',

      orphanLinkCount: 0,
      semanticsProblemCount: 0,
      persistenceProblemCount: 0,

      advancedSystemServices: [
        'org.openhab.storage.json',
        'org.openhab.restauth',
        'org.openhab.addons',
        'org.openhab.marketplace',
        'org.openhab.jsonaddonservice',
        'org.openhab.inbox',
        'org.openhab.sitemap',
        'org.openhab.lsp'
      ],

      expandedTypes: {
        systemSettingsExpanded: this.$f7dim.width >= BREAKPOINTS.XL,
        addonsExpanded: false
      }
    }
  },
  computed: {
    apiEndpoints() {
      return useRuntimeStore().apiEndpoints
    },
    systemSettings() {
      if (this.expandedTypes.systemSettingsExpanded) return this.systemServices
      return this.systemServices.map((service) => {
        const hide = this.advancedSystemServices.includes(service.id)
        return Object.assign({ hidden: hide }, service)
      })
    },
    healthCount() {
      const problemCount = this.orphanLinkCount + this.semanticsProblemCount + this.persistenceProblemCount
      return problemCount.toString()
    },
    settingsNavigationSections() {
      return getAdminMenuPageSections('settings', this.runtimeStore)
    },
    ...mapStores(useComponentsStore, useRuntimeStore),
    ...mapWritableState(useRuntimeStore, {
      modelSelectedItem: 'modelSelectedItem'
    })
  },
  watch: {
    apiEndpoints() {
      this.loadMenu()
      this.loadCounters()
    }
  },
  methods: {
    enableSearch() {
      f7.searchbar.enable('.searchbar-demo')
    },
    loadMenu() {
      if (!this.apiEndpoints) return

      // can be done in parallel!
      if (useRuntimeStore().apiEndpoint('services')) {
        api.getServices().then((data) => {
          this.systemServices = data
            .filter((s) => s.category === 'system' && s.id !== 'org.openhab.persistence')
            .sort((s1, s2) => this.sortByLabel(s1, s2))
          this.addonsServices = data.filter((s) => s.category !== 'system').sort((s1, s2) => this.sortByLabel(s1, s2))
          this.servicesLoaded = true
        })
      }
      if (useRuntimeStore().apiEndpoint('addons')) {
        api
          .getAddons({ serviceId: 'all' })
          .then((data) => {
            this.addonsInstalled = data
              .filter(
                (a) =>
                  a.installed &&
                  ![
                    'application/vnd.openhab.ruletemplate',
                    'application/vnd.openhab.uicomponent;type=widget',
                    'application/vnd.openhab.uicomponent;type=blocks'
                  ].includes(a.contentType)
              )
              .sort((s1, s2) => this.sortByLabel(s1, s2))
            this.persistenceAddonsInstalled = this.addonsInstalled.filter((a) => a.installed && a.type === 'persistence')
            this.addonsLoaded = true
          })
          .catch((error) => {
            console.error('Error loading addons:', error.message)
            this.addonsLoaded = true
          })
      }
    },
    sortByLabel(s1, s2) {
      return s1.label.toLowerCase() > s2.label.toLowerCase() ? 1 : -1
    },
    loadCounters() {
      if (!this.apiEndpoints) return
      if (useRuntimeStore().apiEndpoint('links'))
        api
          .getOrphanLinks()
          .then((data) => {
            this.orphanLinkCount = data.length
          })
          .catch((error) => {
            console.error('Error loading orphan links:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('items'))
        api
          .getSemanticsHealth()
          .then((data) => {
            this.semanticsProblemCount = data.length
          })
          .catch((error) => {
            console.error('Error loading semantics health:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('persistence'))
        api
          .getPersistenceHealth()
          .then((data) => {
            this.persistenceProblemCount = data.length
          })
          .catch((error) => {
            console.error('Error loading persistence health:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('inbox'))
        api
          .getDiscoveredInboxItems({ includeIgnored: false })
          .then((data) => {
            this.inboxCount = data.filter((e) => e.flag === 'NEW').length.toString()
          })
          .catch((error) => {
            console.error('Error loading inbox items:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('things'))
        api
          .getThings({ staticDataOnly: true })
          .then((data) => {
            this.thingsCount = data.length.toString()
          })
          .catch((error) => {
            console.error('Error loading things:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('items'))
        api
          .getItems({ staticDataOnly: true })
          .then((data) => {
            this.itemsCount = data.length.toString()
          })
          .catch((error) => {
            console.error('Error loading items:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('sitemaps'))
        api
          .getSitemaps()
          .then((data) => {
            this.sitemapsCount = data.length
          })
          .catch((error) => {
            console.error('Error loading sitemaps:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('transformations'))
        api
          .getTransformations()
          .then((data) => {
            this.transformationsCount = data.length.toString()
          })
          .catch((error) => {
            console.error('Error loading transformations:', error.message)
          })

      if (useRuntimeStore().apiEndpoint('rules'))
        api
          .getRules({ staticDataOnly: true })
          .then((data) => {
            this.rulesCount = data.filter((r) => r.tags.indexOf('Scene') < 0 && r.tags.indexOf('Script') < 0).length.toString()
            this.scenesCount = data.filter((r) => r.tags.indexOf('Scene') >= 0).length.toString()
            this.scriptsCount = data.filter((r) => r.tags.indexOf('Script') >= 0).length.toString()
          })
          .catch((error) => {
            console.error('Error loading rules:', error.message)
          })
    },
    expand(type) {
      this.expandedTypes[type] = true
    },
    expandAll() {
      Object.keys(this.expandedTypes).forEach((type) => this.expand(type))
    },
    settingsMenuBadge(item) {
      if (item.id === 'things' && this.inboxCount > 0) return this.inboxCount
      return undefined
    },
    settingsMenuAfter(item) {
      switch (item.id) {
        case 'things':
          return this.inboxCount > 0 ? this.thingsCount + '+' : this.thingsCount
        case 'items':
          return this.itemsCount
        case 'transformations':
          return this.transformationsCount
        case 'pages':
          return this.componentsStore.pages().length
        case 'sitemaps':
          return this.sitemapsCount
        case 'rules':
          return this.rulesCount
        case 'scenes':
          return this.scenesCount
        case 'scripts':
          return this.scriptsCount
        default:
          return undefined
      }
    },
    settingsMenuBadgeColor(item) {
      if (item.id === 'things' && this.inboxCount > 0) return 'red'
      return 'theme-alt'
    },
    handleSettingsMenuItemClick(item) {
      if (item.id === 'model') this.modelSelectedItem = null
    },
    onPageInit() {
      this.loadMenu()
    },
    onPageAfterIn() {
      // this.loadMenu()
      this.loadCounters()
    }
  }
}
</script>

<style lang="stylus">
.device-desktop .settings-menu
  --f7-list-item-footer-line-height 1.3
  @media (min-width 1450px)
    .row
      width 1065px
      max-width 100%
    .settings-col
      width 33%
.settings-menu .icon
  color var(--oh-theme-alt-color)
.theme-filled .settings-menu .icon
  color var(--f7-color-gray) !important
.aurora .settings-menu .icon
  font-size 24px
</style>
