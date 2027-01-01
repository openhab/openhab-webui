<template>
  <f7-app
    v-if="init"
    v-bind="f7params"
    :style="{
      visibility: userStore.user || componentsStore.page('overview') || communicationFailureMsg ? '' : 'hidden'
    }">
    <!-- Left Panel -->
    <f7-panel
      v-show="ready"
      left
      :cover="showSidebar ? true : null"
      class="sidebar"
      :visible-breakpoint="hostMenu ? null : BREAKPOINTS.MD"
      :swipe="!hostMenu && !$device.desktop && !uiOptionsStore.disableLeftPanelSwipe"
      :swipe-active-area="50">
      <f7-page>
        <!-- openHAB Logo -->
        <f7-link href="/overview/" class="openhab-logo no-ripple" panel-close @click.capture="handleSidebarClick">
          <div class="logo-inner">
            <img v-if="uiOptionsStore.darkMode === 'dark'" src="@/images/openhab-logo-white.svg" type="image/svg+xml" width="196px" />
            <img v-else src="@/images/openhab-logo.svg" type="image/svg+xml" width="196px" />
          </div>
        </f7-link>
        <f7-link class="breakpoint-pin" @click="toggleVisibleBreakpoint">
          <f7-icon size="14" :f7="uiOptionsStore.visibleBreakpointDisabled ? 'pin' : 'pin_filled'" color="gray" />
        </f7-link>

        <!-- Pages -->
        <f7-list v-if="ready" @click.capture="handleSidebarClick">
          <f7-list-item v-if="runtimeStore.apiEndpoint('ui') && (!pages || !pages.length)">
            <span
              ><em>{{ t('sidebar.noPages') }}</em></span
            >
          </f7-list-item>
          <f7-list-item
            v-for="page in pages"
            :animate="false"
            :key="page.uid"
            :class="{ currentsection: currentPath.page?.[page.uid] }"
            :link="'/page/' + page.uid"
            :title="page.config.label"
            view=".view-main"
            no-chevron
            panel-close>
            <template #media>
              <oh-icon :icon="getPageIcon(page)" height="18" width="18" />
            </template>
          </f7-list-item>
        </f7-list>

        <!-- Chat -->
        <f7-list v-if="!uiOptionsStore.hideChatMenu" class="admin-links">
          <f7-list-item link="/chat" :title="t('chat.title')" no-chevron panel-close :class="{ currentsection: currentPath.chat }">
            <template #media>
              <f7-icon ios="f7:chat_bubble_2" aurora="f7:chat_bubble_2" md="material:chat" />
            </template>
          </f7-list-item>
        </f7-list>

        <!-- Administration Section Header -->
        <f7-block-title v-if="userStore.isAdmin()">
          {{ t('sidebar.administration') }}
        </f7-block-title>

        <!-- Settings -->
        <f7-list v-if="userStore.isAdmin()" class="admin-links" @click.capture="handleSidebarClick">
          <f7-list-item
            no-chevron
            link="/settings/"
            :title="t('sidebar.settings')"
            view=".view-main"
            :animate="false"
            :class="{ currentsection: isMainMenuHighlighted('settings', $refs.settingsSubmenu) }">
            <template #media>
              <f7-icon ios="f7:gear_alt_fill" aurora="f7:gear_alt_fill" md="material:settings" color="gray" />
            </template>
            <template #after>
              <f7-link class="section-toggle" @click.prevent="toggleSection('settings', $event)">
                <f7-icon :f7="sectionChevron('settings')" />
              </f7-link>
            </template>
          </f7-list-item>
          <li>
            <transition name="submenu">
              <sidebar-admin-submenu
                v-show="isOpen('settings')"
                ref="settingsSubmenu"
                section="settings"
                :active-path="currentPath.settings"
                @navigate="handleSidebarSubmenuNavigate" />
            </transition>
          </li>

          <!-- Add-on Store -->
          <f7-list-item
            no-chevron
            link="/addons/"
            :title="t('sidebar.addOnStore')"
            view=".view-main"
            :animate="false"
            :class="{ currentsection: currentPath.addons?.$end }">
            <template #media>
              <f7-icon ios="f7:bag_fill" aurora="f7:bag_fill" md="material:shopping_bag" color="gray" />
            </template>
            <template #after>
              <f7-link class="section-toggle" @click.prevent="toggleSection('addons', $event)">
                <f7-icon :f7="sectionChevron('addons')" />
              </f7-link>
            </template>
          </f7-list-item>
          <li>
            <transition name="submenu">
              <ul v-show="isOpen('addons') && runtimeStore.apiEndpoint('addons')" class="menu-sublinks">
                <f7-list-item
                  v-for="section in Object.keys(AddonTitles)"
                  :key="section"
                  :link="`/addons/${section}/`"
                  :title="AddonTitles[section]"
                  view=".view-main"
                  panel-close
                  :animate="false"
                  no-chevron
                  :class="{ currentsection: currentPath.addons?.[section] }">
                  <template #media>
                    <f7-icon :f7="AddonIcons[section]" color="gray" />
                  </template>
                </f7-list-item>
              </ul>
            </transition>
          </li>

          <!-- Security -->
          <template v-if="runtimeStore.apiEndpoint('auth')">
            <f7-list-item
              no-chevron
              link="/security/"
              :title="t('sidebar.security')"
              view=".view-main"
              :animate="false"
              :class="{ currentsection: currentPath.security?.$end }">
              <template #media>
                <f7-icon ios="f7:lock_shield_fill" aurora="f7:lock_shield_fill" md="material:security" color="gray" />
              </template>
              <template #after>
                <f7-link class="section-toggle" @click.prevent="toggleSection('security', $event)">
                  <f7-icon :f7="sectionChevron('security')" />
                </f7-link>
              </template>
            </f7-list-item>
            <li>
              <transition name="submenu">
                <ul v-show="isOpen('security')" class="menu-sublinks">
                  <f7-list-item
                    link="/security/users/"
                    :title="$t('security.users.title')"
                    view=".view-main"
                    panel-close
                    :animate="false"
                    no-chevron
                    :class="{ currentsection: currentPath.security?.users }">
                    <template #media>
                      <f7-icon f7="person_2" color="gray" />
                    </template>
                  </f7-list-item>
                  <f7-list-item
                    link="/security/sessions/"
                    :title="$t('security.sessions.title')"
                    view=".view-main"
                    panel-close
                    :animate="false"
                    no-chevron
                    :class="{ currentsection: currentPath.security?.sessions }">
                    <template #media>
                      <f7-icon f7="device_laptop" color="gray" />
                    </template>
                  </f7-list-item>
                  <f7-list-item
                    link="/security/tokens/"
                    :title="$t('security.tokens.title')"
                    view=".view-main"
                    panel-close
                    :animate="false"
                    no-chevron
                    :class="{ currentsection: currentPath.security?.tokens }">
                    <template #media>
                      <f7-icon f7="lock_shield" color="gray" />
                    </template>
                  </f7-list-item>
                </ul>
              </transition>
            </li>
          </template>

          <!-- Developer Tools -->
          <f7-list-item
            no-chevron
            link="/developer/"
            :title="t('sidebar.developerTools')"
            :animate="false"
            :class="{ currentsection: isMainMenuHighlighted('developer', $refs.developerSubmenu) }">
            <template #media>
              <f7-icon ios="f7:wrench_fill" aurora="f7:wrench_fill" md="material:construction" color="gray" />
            </template>
            <template #after>
              <f7-link class="section-toggle" @click.prevent="toggleSection('developer', $event)">
                <f7-icon :f7="sectionChevron('developer')" />
              </f7-link>
            </template>
          </f7-list-item>
          <li>
            <transition name="submenu">
              <sidebar-admin-submenu
                v-show="isOpen('developer')"
                ref="developerSubmenu"
                section="developer"
                :active-path="currentPath.developer"
                @navigate="handleSidebarSubmenuNavigate" />
            </transition>
          </li>
        </f7-list>

        <!-- Help & About -->
        <f7-list class="admin-links" @click.capture="handleSidebarClick">
          <f7-list-item
            no-chevron
            link="/about/"
            :title="t('sidebar.helpAbout')"
            view=".view-main"
            panel-close
            :class="{ currentsection: currentPath.about }">
            <template #media>
              <f7-icon ios="f7:question_circle_fill" aurora="f7:question_circle_fill" md="material:help" color="gray" />
            </template>
          </f7-list-item>
        </f7-list>

        <template #fixed>
          <div v-if="ready && runtimeStore.apiEndpoint('auth')" class="account">
            <div class="display-flex justify-content-center">
              <div v-if="!userStore.user && !componentsStore.pages().filter((p) => p.uid !== 'overview').length" class="hint-signin">
                <em>{{ t('sidebar.tip.signIn') }}<br /><f7-icon f7="arrow_down" size="20" /></em>
              </div>
              <f7-button
                v-if="!loggedIn"
                @click="authorize()"
                icon-f7="lock_shield_fill"
                large
                color="gray"
                icon-size="34"
                :tooltip="t('sidebar.unlockAdmin')" />
            </div>
            <f7-list v-if="userStore.user" media-list @click.capture="handleSidebarClick">
              <f7-list-item
                :title="userStore.user.name"
                :footer="serverDisplayUrl"
                link="/profile/"
                no-chevron
                panel-close
                view=".view-main"
                :class="{ currentsection: currentPath.profile }">
                <template #media>
                  <f7-icon
                    size="36"
                    ios="f7:person_alt_circle_fill"
                    aurora="f7:person_alt_circle_fill"
                    md="f7:person_alt_circle_fill"
                    color="gray" />
                </template>
              </f7-list-item>
            </f7-list>
          </div>
        </template>
      </f7-page>
    </f7-panel>

    <!-- Right Panel -->
    <f7-panel v-if="ready" right reveal dark resizable>
      <panel-right />
      <!-- <f7-view url="/panel-right/"></f7-view> -->
    </f7-panel>

    <f7-panel v-if="runtimeStore.showDeveloperDock" right :visible-breakpoint="BREAKPOINTS.LG" resizable>
      <developer-dock :dock="activeDock" :helpTab="activeHelpTab" :toolTab="activeToolTab" :searchFor="developerSearch" />
    </f7-panel>

    <f7-block v-if="!ready && communicationFailureMsg" class="block-narrow">
      <empty-state-placeholder
        icon="wifi_slash"
        :title="t('error.notReachable.title')"
        :text="t('error.notReachable.msg') + '<br/><br/>Error: ' + communicationFailureMsg" />
      <f7-col>
        <f7-list>
          <f7-list-button color="theme-alt" @click="loadData">
            {{ t('dialogs.retry') }}
          </f7-list-button>
          <f7-list-button color="theme-alt" @click="reload">
            {{ t('about.reload.reloadApp') }}
          </f7-list-button>
          <f7-list-button v-if="showCachePurgeOption" color="red" @click="purgeServiceWorkerAndCaches">
            {{ t('about.reload.purgeCachesAndRefresh') }}
          </f7-list-button>
        </f7-list>
      </f7-col>
    </f7-block>

    <!-- Do NOT preload previous page, because when using async/asyncComponent for routes,
     a router bug incorrectly makes the preloaded page visible and hides the current page -->
    <!-- Diable iOS swipe back as it requires preloading previous page -->
    <f7-view
      v-show="ready"
      url="/"
      :main="true"
      class="safe-areas"
      :class="{ 'log-dock-offset': showDockedLogViewer && !logDockFullscreen }"
      :master-detail-breakpoint="BREAKPOINTS.MD"
      :browser-history="true"
      :browser-history-root="origin"
      browser-history-separator=""
      :preload-previous-page="false"
      :ios-swipe-back="false"
      :animate="!uiOptionsStore.disablePageTransitionAnimation" />

    <voice-indicator />

    <Teleport to="body">
      <div v-if="showDockedLogViewer" class="log-dock" :class="{ fullscreen: logDockFullscreen }" :style="logDockStyle">
        <div class="log-dock-resize-handle" @pointerdown.prevent="startDockResize" />
        <log-viewer-embedded
          :fullscreen="logDockFullscreen"
          @hide="setLogDockVisible(false)"
          @toggle-fullscreen="toggleLogDockFullscreen" />
      </div>
    </Teleport>
  </f7-app>
</template>

<style lang="stylus">
// The app draws the top bar: hide Main UI's bar on pages but keep its height.
// The app's bar sits above the web view (navbarHeight 0): keep no height either.
// The app shows the menu: hide the sidebar.
.host-navbar
  .view-main .navbar:not(.popup .navbar)
    > .navbar-bg, > .navbar-inner > .left, > .navbar-inner > .title, > .navbar-inner > .right
      opacity 0 !important
      pointer-events none !important
  &:not(.host-navbar-outside)
    .panel, .panel-backdrop
      --f7-appbar-app-offset var(--f7-navbar-height)
.host-navbar-outside .view-main
  --f7-navbar-height 0px
  --f7-navbar-large-title-height 0px
  .navbar .title-large
    display none
.host-menu .panel-left
  display none !important

.panel-left::-webkit-scrollbar /* WebKit */
  width 0
  height 0

.panel-left
  scrollbar-width none /* Firefox */
  -ms-overflow-style none  /* IE 10+ */

  .block-title
    margin-left var(--f7-block-padding-horizontal)

  .page
    background #f5f5f5 !important
    padding-bottom calc(var(--f7-tabbar-labels-height) + var(--f7-safe-area-bottom))
    padding-left var(--f7-safe-area-left)
    width calc(var(--f7-panel-width) + var(--f7-safe-area-left))
  .openhab-logo
    margin-top var(--f7-safe-area-top)
    .logo-inner
      background-color #fff
      padding 2.25rem 2rem
  .list
    margin-top 0
    .item-link
      .item-content
        padding-left var(--f7-list-item-padding-horizontal)
      .item-inner
        padding-right var(--f7-list-chevron-icon-area) !important
      .item-inner:before // chevron
        right var(--f7-list-item-padding-horizontal)
  .currentsection
    background-color var(--oh-theme-alt-color-tint)
    color var(--f7-color-white)
    --f7-list-chevron-icon-color var(--f7-color-white)
    .icon
      color var(--f7-color-white) !important

  .submenu-enter-active
    transition: max-height 0.4s cubic-bezier(0.4, 0, 0.2, 1) !important
    overflow: hidden
    display: block

  .submenu-leave-active
    transition: max-height 0.3s cubic-bezier(0.4, 0, 1, 1) !important
    overflow: hidden
    display: block

  .submenu-enter-from, .submenu-leave-to
    max-height: 0 !important

  .submenu-enter-to, .submenu-leave-from
    max-height: 1000px !important

  .list.admin-links .link.section-toggle i.icon.f7-icons
    font-family 'framework7-core-icons' !important
    font-size var(--f7-list-chevron-icon-font-size)
    position absolute
    right 16px
    top 50%
    transform translateY(-50%)
    width 8px
    height 14px

  .account
    z-index 300
    height calc(var(--f7-tabbar-labels-height) + var(--f7-safe-area-bottom))
    background #f5f5f5 !important
    position fixed
    bottom 0
    width 100%
    overflow visible
    .hint-signin
      position absolute
      bottom calc(var(--f7-tabbar-labels-height) + var(--f7-safe-area-bottom))
      width 50%
      text-align center
    .list
      position absolute
      bottom 0
      left 0
      width 100%
      margin-bottom 0
      height calc(var(--f7-tabbar-labels-height) + var(--f7-safe-area-bottom))
      ul
        height 100%
  .breakpoint-pin
    position fixed
    top calc(var(--f7-safe-area-top))
    right 0
    margin 12px 10px
    opacity 0
  @media (--media-MD-up)
    .breakpoint-pin
      opacity 0.75

.panel-left:not(.panel-in-breakpoint),
.panel-right:not(.panel-in-breakpoint)
  z-index 10001

.with-panel-left-cover .panel-backdrop-in,
.with-panel-left-push .panel-backdrop-in,
.with-panel-left-reveal .panel-backdrop-in,
.with-panel-right-cover .panel-backdrop-in,
.with-panel-right-push .panel-backdrop-in,
.with-panel-right-reveal .panel-backdrop-in
  z-index 10000

.aurora
  .account
    --f7-list-item-padding-vertical 4px
    .item-title-row::before
      visibility hidden

.dark
  .panel-left
    .page
      background #232323 !important
    .account
      background #232323 !important
    .currentsection
      background-color var(--oh-theme-alt-color-shade)
  .openhab-logo
    .logo-inner
      background #111111 !important

.section-toggle
  width 36px
  color gray

.safe-areas.log-dock-offset
  height calc(100dvh - var(--log-dock-height)) !important
  max-height calc(100dvh - var(--log-dock-height)) !important

.log-dock
  position fixed !important
  bottom 0
  z-index 10000
  height var(--log-dock-height)
  max-height var(--log-dock-height)
  border-top 1px solid var(--f7-bars-border-color)
  background var(--f7-page-bg-color)
  box-shadow 0 -8px 24px rgba(0, 0, 0, 0.16)
  overflow hidden
  display flex
  flex-direction column
  --log-viewer-height 100%

  > *:not(.log-dock-resize-handle)
    flex 1
    min-height 0

.log-dock-resize-handle
  position absolute
  top 0
  left 0
  right 0
  height 5px
  cursor ns-resize
  z-index 1
  &:hover
    background var(--oh-theme-alt-color)
    opacity 0.35

.log-dock.fullscreen
  height calc(100dvh - var(--f7-safe-area-top))
  max-height none

:root
  --log-dock-height clamp(120px, 34vh, 460px)
</style>

<script>
// oxlint-disable unicorn/no-useless-promise-resolve-reject
import { nextTick, defineAsyncComponent } from 'vue'
import { f7, f7ready } from 'framework7-vue'
import { mapStores, mapWritableState } from 'pinia'

import dayjs from 'dayjs'
import dayjsLocales from 'dayjs/locale.json'

import buildInfo from '@/assets/build-info'

import routes from '@/js/routes.js'
import PanelRight from '@/pages/panel-right.vue'
import { getPageIcon } from '@/pages/page-type'
import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'
import SidebarAdminSubmenu from '@/components/navigation/sidebar-admin-submenu.vue'
import VoiceIndicator from '@/components/voice/voice-indicator.vue'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

import auth from '@/components/auth-mixin'
import connectionHealth from '@/components/connection-health-mixin'
import sseEvents from '@/components/sse-events-mixin'

import { useDialog } from '@/js/composables/useDialog'

import { i18n, loadLocaleMessages } from '@/js/i18n'

import { useI18n } from 'vue-i18n'

import { AddonIcons, AddonTitles } from '@/assets/addon-store'

import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { useStatesStore } from '@/js/stores/useStatesStore'
import { useUserStore } from '@/js/stores/useUserStore'
import { useComponentsStore } from '@/js/stores/useComponentsStore'
import { useSemanticsStore } from '@/js/stores/useSemanticsStore'
import { useModelStore } from '@/js/stores/useModelStore'

import { BREAKPOINTS } from '@/js/constants/breakpoints'
import { useHostApp } from '@/js/host-bridge/app'
import { hostAuthState } from '@/js/host-bridge/auth'
import { hostInfo, hostTakesOver } from '@/js/host-bridge/bridge'
import { sidebarMenuState } from '@/js/host-bridge/sidebar'
import { getRoot } from '@/api'
import { isUnauthorized } from '@/js/hey-api'
import { request } from 'framework7'

const dayjsLocalesGlob = import.meta.glob('../node_modules/dayjs/esm/locale/*.js', { import: 'default' })

export default {
  mixins: [auth, connectionHealth, sseEvents],
  components: {
    EmptyStatePlaceholder,
    PanelRight,
    LogViewerEmbedded: defineAsyncComponent(() => import('@/pages/developer/log-viewer/log-viewer-embedded.vue')),
    SidebarAdminSubmenu,
    VoiceIndicator,
    DeveloperDock: defineAsyncComponent(() => import('@/components/developer/developer-dock.vue'))
  },
  setup() {
    const { locale, mergeLocaleMessage: globalMergeLocaleMessage } = useI18n({ useScope: 'global' })
    const { t, te, mergeLocaleMessage: localMergeLocaleMessage } = useI18n({ useScope: 'local' })
    const { startAudioWebSocket, triggerDialog } = useDialog()
    // required for notReachable error screen:
    loadLocaleMessages('common', globalMergeLocaleMessage)
    loadLocaleMessages('about', localMergeLocaleMessage)
    loadLocaleMessages('chat', localMergeLocaleMessage)
    loadLocaleMessages('empty-states', localMergeLocaleMessage)

    return {
      t,
      te,
      localMergeLocaleMessage,
      globalMergeLocaleMessage,
      locale,
      startAudioWebSocket,
      triggerDialog,
      BREAKPOINTS
    }
  },
  data() {
    let theme = localStorage.getItem('openhab.ui:theme')

    if ((!theme || theme === 'auto') && hostInfo()?.theme) {
      theme = hostInfo().theme
    }

    if ((!theme || theme === 'auto') && typeof window.OHApp?.preferTheme === 'function') {
      theme = window.OHApp.preferTheme()
    }

    // choose Aurora as the default theme for desktops
    if ((!theme || theme === 'auto') && this.$device.desktop) {
      theme = 'aurora'
    }

    return {
      init: false,
      ready: false,

      // Framework7 Parameters
      f7params: {
        id: 'org.openhab.ui', // App bundle ID
        name: 'openHAB', // App name
        version: buildInfo.version, // App version
        theme: theme || 'auto',
        // theme: (document.documentURI && document.documentURI.indexOf('?theme=ios') > 0) ? 'ios'
        //   : (document.documentURI && document.documentURI.indexOf('?theme=md') > 0) ? 'md'
        //     : 'auto', // Automatic theme detection
        autoDarkMode: useUIOptionsStore().isAutoDarkMode(),
        // App routes
        routes,
        // Enable panel left visibility breakpoint
        panel: {
          leftBreakpoint: hostTakesOver('menu') ? undefined : BREAKPOINTS.MD,
          rightBreakpoint: BREAKPOINTS.LG
        },
        card: {
          swipeToClose: true
        },
        statusbar: {
          overlay: 'auto',
          iosOverlaysWebView: true,
          androidOverlaysWebView: false
        },
        touch: {
          tapHold: true
        },
        // Lazy loading settings
        lazy: {
          threshold: 50,
          sequential: false
        }
      },

      pages: null,
      showSidebar: true,
      loggedIn: false,

      openSections: {},

      activeDock: 'tools',
      activeToolTab: 'pin',
      activeHelpTab: 'current',
      developerSearch: null,
      currentUrl: '',

      mainViewBounds: {
        left: 0,
        right: 0
      },

      logDockFullscreen: false,

      // Whether a native host takes over our side menu
      hostMenu: hostTakesOver('menu'),

      // Tracks whether the log-viewer page is active. Updated at pageBeforeIn (entering
      // log-viewer) and pageAfterIn (leaving log-viewer) so the dock is only shown after
      // the page transition completes, avoiding interference with F7's router.
      logViewerPageActive: false
    }
  },
  computed: {
    origin() {
      return window.location.origin
    },
    currentPath() {
      // Returns a hierarchical object representation of the currentUrl.
      //   '/settings/services/openhabcloud/' -> currentPath.settings.services.openhabcloud
      //   { $key: 'settings', settings: { $key: 'services', services: { $key: 'openhabcloud', openhabcloud: { $end: true } } } }
      // When the object has no sub-objects, it will contain '$end': true:
      //   '/settings/' -> currentPath.settings.$end is true
      //   '/settings/addons/' -> currentPath.settings.$end is undefined, but currentPath.settings.addons.$end is true
      // To ease traversing the object, each level also has a '$key' property containing the name of the segment
      //   '/settings/services/openhabcloud/' -> currentPath.$key: 'settings', currentPath.settings.$key: 'services', and so on.
      return this.currentUrl
        .replace(/\?.*$/, '') // strip query parameters
        .replace(/^\/|\/$/g, '') // strip leading and trailing slashes
        .split('/')
        .reduceRight(
          (a, b) => {
            return { $key: b, [b]: a }
          },
          { $end: true }
        )
    },
    serverDisplayUrl() {
      return window.location.origin
    },
    // Returns the menu structure/state for native apps to render
    hostMenuState() {
      if (!this.hostMenu || !this.ready) return null
      // Wait for the translations, or the app would show the raw keys.
      if (!this.te('chat.title') || !this.$te('sidebar.helpAbout')) return null
      return sidebarMenuState({ t: this.t, globalT: this.$t, pages: this.pages, currentUrl: this.currentUrl, loggedIn: this.loggedIn })
    },
    showDockedLogViewer() {
      return this.runtimeStore.showLogDock && !this.logViewerPageActive
    },
    logDockStyle() {
      const { left, right } = this.mainViewBounds
      return {
        left: `${left}px`,
        right: `${right}px`
      }
    },
    ...mapStores(useUIOptionsStore, useComponentsStore, useUserStore, useRuntimeStore, useStatesStore),
    ...mapWritableState(useUIOptionsStore, ['logDockHeight']),
    ...mapWritableState(useRuntimeStore, {
      modelSelectedItem: 'modelSelectedItem'
    })
  },
  watch: {
    'statesStore.sseConnected': {
      handler: function (connected) {
        console.debug('sseConnected', connected)
        if (typeof window.OHApp?.sseConnected === 'function') {
          try {
            window.OHApp.sseConnected(connected)
          } catch {}
        }
      },
      immediate: true // provides initial (not changed yet) state
    },
    'runtimeStore.locale': {
      handler: function (newValue, oldValue) {
        console.debug('App locale change', newValue)
        // update i18n globals
        this.locale = useRuntimeStore().locale

        loadLocaleMessages('common', this.globalMergeLocaleMessage)
          .then(() => {
            f7.params.dialog.buttonOk = this.$t('dialogs.ok')
            f7.params.dialog.buttonCancel = this.$t('dialogs.cancel')
            f7.params.smartSelect.searchbarDisableText = this.$t('dialogs.cancel')
            f7.params.smartSelect.searchbarPlaceholder = this.$t('dialogs.search')
            f7.params.smartSelect.sheetCloseLinkText = this.$t('dialogs.done')
            f7.params.smartSelect.popupCloseLinkText = this.$t('dialogs.close')
            f7.params.smartSelect.pageBackLinkText = this.$t('dialogs.back')
            f7.params.smartSelect.nothingFoundText = this.$t('dialogs.search.nothingFound')
          })
          .catch((err) => {
            console.error('Error loading locale messages: ', err)
          })

        loadLocaleMessages('about', this.globalMergeLocaleMessage)
      }
    },
    logDockHeight: {
      immediate: true,
      handler(val) {
        if (val) document.documentElement.style.setProperty('--log-dock-height', val + 'px')
      }
    },
    'uiOptionsStore.sidebarSubmenuCustomizationSection': {
      handler(section) {
        if (!section) return
        this.openSections = {
          ...this.openSections,
          [section]: true
        }
      }
    },
    currentUrl() {
      if (this.logDockFullscreen) this.logDockFullscreen = false
      const customizationSection = this.uiOptionsStore.sidebarSubmenuCustomizationSection
      if (customizationSection && !this.currentPath[customizationSection]) {
        this.uiOptionsStore.sidebarSubmenuCustomizationSection = null
      }
    }
  },
  methods: {
    refreshLogDockLayout() {
      const mainViewEl = document.querySelector('.view-main.safe-areas')
      if (!mainViewEl) {
        this.mainViewBounds = { left: 0, right: 0 }
        return
      }

      const rect = mainViewEl.getBoundingClientRect()
      const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0

      this.mainViewBounds = {
        left: Math.max(0, Math.round(rect.left)),
        right: Math.max(0, Math.round(viewportWidth - rect.right))
      }
    },
    handleSidebarSubmenuNavigate(item) {
      if (item.id === 'model') this.modelSelectedItem = null
    },
    loadData(useCredentials) {
      performance.mark('loadDataStart')
      const useCredentialsPromise = useCredentials ? this.setBasicCredentials() : Promise.resolve()
      return useCredentialsPromise
        .then(() => {
          // Use F7 Requests here as error handling below is for XmlHttpRequest (XHR) and not fetch (as used by hey-api)
          return request.json('/rest/')
        })
        .catch((err) => {
          if (isUnauthorized(err)) {
            console.info('openHAB REST API connection failed: 401 Unauthorized. Authorizing against reverse proxy ...')
            if (!useCredentials) {
              // try again with credentials
              this.loadData(true)
              return Promise.reject()
            }
            nextTick(() => {
              f7.dialog.login(
                window.location.host,
                'openHAB',
                (username, password) => {
                  this.setBasicCredentials(username, password)
                  getRoot()
                    .then(() => {
                      this.storeBasicCredentials()
                      this.loadData()
                    })
                    .catch((err) => {
                      if (isUnauthorized(err)) {
                        this.clearBasicCredentials()
                        this.loadData()
                        return Promise.reject()
                      }
                    })
                },
                () => {
                  return Promise.reject()
                }
              )
            })
            return Promise.reject()
          } else if (err.message === 'Found' || err.status === 302) {
            console.info('openHAB REST API connection failed: 302 (Found). Redirecting ...')
            // Redirection handling (e.g. when using auth_request in nginx)
            // technically correct way, but unreliable because XhrHttpRequest follows the redirect itself and fails because of CORS policy
            if (err.xhr.HEADERS_RECEIVED > 0) {
              const headersObj = {}
              err.xhr
                .getAllResponseHeaders()
                .trim()
                .split(/[\r\n]+/)
                .forEach((line) => {
                  const parts = line.split(':\t')
                  headersObj[parts[0]] = parts[1]
                })
              // Redirect according to location header but modify URL arguments to redirect back to the UI and not the REST API after authentication
              window.location.replace(headersObj['location'].replace(window.location.href + 'rest', window.location.href))
            }
          } else if (err.message === 0 || err.status === 0) {
            console.info('openHAB REST API connection failed: 0 (unknown). Unloading service-worker and reloading PWA ...')
            // XhrHttpRequest has message & status 0 if the redirected request failed due to CORS policy
            // Follow the authentication redirect by unloading service-worker and reloading PWA
            if ('serviceWorker' in window.navigator) {
              window.navigator.serviceWorker.getRegistration().then((reg) => {
                reg.unregister().then(() => {
                  console.info('Unregistered service-worker, reloading now.')
                  window.location.reload()
                })
              })
            }
          } else {
            console.error('openHAB REST API connection failed fatal:', err)
            // Make sure this is set to a value, otherwise the page won't show up
            this.communicationFailureMsg = err.message || err.status || 'Unknown Error'
            return Promise.reject('openHAB REST API connection failed with error: ' + err.message || err.status)
          }
        })
        .then((res) => res.data)
        .then((rootResponse) => {
          // store the REST API services present on the system
          useRuntimeStore().setRootResource(rootResponse)
          if (!useRuntimeStore().apiEndpoint('auth')) useUserStore().setNoAuth(true)
          return rootResponse
        })
        .then(() => {
          return useSemanticsStore().loadSemantics(i18n)
        })
        .catch((err) => {
          if (isUnauthorized(err)) {
            console.info('openHAB REST API implicit user role is disabled. Authorizing ...')
            this.authorize(false) // will redirect to auth page, redirecting back to Main UI triggers new load
          } else {
            return Promise.reject(err)
          }
        })
        .then(() => {
          let locale = useRuntimeStore().locale.toLocaleLowerCase()
          let dayjsLocalePromise = Promise.resolve(null)
          // try to resolve the dayjs file to load if it exists
          if (locale) {
            // there is no single Norwegian locale in dayjs, so use nb (Norwegian Bokmål)
            if (locale === 'no' || locale === 'no-no') locale = 'nb'

            const dayjsLocale = dayjsLocales.find(
              (l) => l.key === locale || l.key === locale.toLowerCase() || (locale.split('-')[0] !== 'en' && l.key === locale.split('-')[0])
            )
            const dayjsLoader = dayjsLocale ? dayjsLocalesGlob[`../node_modules/dayjs/esm/locale/${dayjsLocale.key}.js`] : null
            dayjsLocalePromise = dayjsLoader
              ? dayjsLoader().catch((error) => {
                  console.error('Error fetching Day.js locale: ', error, dayjsLocale)
                })
              : Promise.resolve(null)
          }
          return Promise.all([useComponentsStore().loadPagesAndWidgets(), dayjsLocalePromise])
        })
        .then((data) => {
          this.pages = useComponentsStore()
            .pages()
            .filter((p) => p.config.sidebar && this.pageIsVisible(p))
            .sort((p1, p2) => {
              const order1 = p1.config.order || 1000
              const order2 = p2.config.order || 1000
              return order1 - order2
            })
          this.updateTitle()

          if (data[1]) {
            dayjs.locale(data[1], null, false)
            console.log('Day.js locale set to', dayjs.locale())
          }
          // load & build the semantic model
          useModelStore().loadSemanticModel()
        })
        .then(() => {
          // finished with loading
          this.ready = true

          nextTick(() => this.refreshLogDockLayout())

          performance.mark('loadDataEnd')
          const measure = performance.measure('loadData', 'loadDataStart', 'loadDataEnd')
          console.info(`Init data loading: ${measure.duration.toFixed(2)} ms`)
          return Promise.resolve()
        })
    },
    pageIsVisible(page) {
      if (!page.config.visibleTo) return true
      if (useUserStore().noAuth) return true
      const user = useUserStore().user
      if (!user) return false
      if (user.roles && user.roles.some((r) => page.config.visibleTo.indexOf('role:' + r) >= 0)) return true
      if (page.config.visibleTo.indexOf('user:' + user.name) >= 0) return true
      return false
    },
    getPageIcon,
    updateThemeOptions() {
      if (useUIOptionsStore().visibleBreakpointDisabled) {
        nextTick(() => {
          f7.panel.get('left').disableVisibleBreakpoint()
        })
      }
    },
    isMainMenuHighlighted(section, submenu) {
      const sectionPath = this.currentPath[section]
      if (!sectionPath) return false
      if (sectionPath.$end) return true // highlight when on the /section/ itself

      // don't highlight when on a section submenu page that is available in the sidebar
      if (submenu?.hasVisibleItem(sectionPath.$key)) return false

      // highlight when on a section submenu page that is NOT available in the sidebar and thus has no direct link to it
      // e.g. /settings/services/ and /settings/addons/
      return true
    },
    toggleDeveloperDock() {
      if (!useUserStore().isAdmin()) return
      useRuntimeStore().showDeveloperDock = !useRuntimeStore().showDeveloperDock
      if (useRuntimeStore().showDeveloperDock) useStatesStore().startTrackingStates()
    },
    selectDeveloperDock(dockOpts) {
      if (dockOpts) {
        if (dockOpts.dock) this.activeDock = dockOpts.dock
        if (dockOpts.helpTab) this.activeHelpTab = dockOpts.helpTab
        if (dockOpts.toolTab) this.activeToolTab = dockOpts.toolTab
        if (dockOpts.searchFor) {
          if (this.developerSearch === dockOpts.searchFor) {
            // if the search term is the same, reset the search
            this.developerSearch = ''
          }
          // set the search term in nextTick to allow the reset to register in the developer-sidebar's watched prop
          nextTick(() => {
            this.developerSearch = dockOpts.searchFor
          })
        }
      }
      if (!useRuntimeStore().showDeveloperDock) this.toggleDeveloperDock()
    },
    toggleVisibleBreakpoint() {
      f7.panel.get('left').toggleVisibleBreakpoint()
      useUIOptionsStore().visibleBreakpointDisabled = f7.panel.get('left').visibleBreakpointDisabled
    },
    setLogDockVisible(visible) {
      if (visible && !useUserStore().isAdmin()) return
      useRuntimeStore().showLogDock = visible
      if (!visible) this.logDockFullscreen = false
    },
    toggleLogDock() {
      this.setLogDockVisible(!useRuntimeStore().showLogDock)
    },
    toggleLogDockFullscreen() {
      if (!useRuntimeStore().showLogDock) this.setLogDockVisible(true)
      this.logDockFullscreen = !this.logDockFullscreen
      if (!this.logDockFullscreen) {
        this.$nextTick(() => this.avoidLogDockOverflow())
      }
    },
    avoidLogDockOverflow() {
      if (this.logDockFullscreen || !useRuntimeStore().showLogDock) return

      const maxHeight = window.innerHeight
      const currentHeight =
        this.logDockHeight || parseInt(getComputedStyle(document.documentElement).getPropertyValue('--log-dock-height')) || 300
      if (currentHeight > maxHeight) {
        this.logDockHeight = Math.round(maxHeight)
      }
    },
    startDockResize(ev) {
      const startY = ev.clientY
      const startHeight =
        this.logDockHeight || parseInt(getComputedStyle(document.documentElement).getPropertyValue('--log-dock-height')) || 300
      const minHeight = 120
      const maxHeight = window.innerHeight * 0.85

      const onMove = (moveEv) => {
        const delta = startY - moveEv.clientY
        this.logDockHeight = Math.round(Math.min(maxHeight, Math.max(minHeight, startHeight + delta)))
      }

      const finish = () => {
        if (this._logDockResizeHandlers) {
          const { onMove: m, onUp: u, onCancel: c } = this._logDockResizeHandlers
          window.removeEventListener('pointermove', m)
          window.removeEventListener('pointerup', u)
          window.removeEventListener('pointercancel', c)
          this._logDockResizeHandlers = null
        }
      }

      const onUp = () => finish()
      const onCancel = () => finish()

      this._logDockResizeHandlers = { onMove, onUp, onCancel }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp, { once: true })
      window.addEventListener('pointercancel', onCancel, { once: true })
    },
    keyDown(ev) {
      if (!(ev.shiftKey && ev.altKey)) return

      // Claim our known shortcuts unconditionally so the OS/browser never
      // inserts an extended character (e.g. ¬, Ð, ˝) even when an input is focused.
      const ourKeys = ['KeyD', 'KeyF', 'KeyL', 'KeyM']
      if (!ourKeys.includes(ev.code)) return
      ev.preventDefault()
      ev.stopPropagation()

      switch (ev.code) {
        case 'KeyD':
          this.toggleDeveloperDock()
          break
        case 'KeyF':
          if (useRuntimeStore().showLogDock) this.toggleLogDockFullscreen()
          break
        case 'KeyL':
          this.toggleLogDock()
          break
        case 'KeyM':
          // The app shows the menu, Main UI's sidebar is hidden
          if (this.hostMenu) break
          const leftPanel = f7.panel.get('left')
          if (leftPanel.opened) {
            leftPanel.close()
          } else {
            leftPanel.open()
          }
          break
      }
    },
    updateUrl(newUrl) {
      this.currentUrl = newUrl
      useRuntimeStore().pagePath = this.currentUrl
    },
    updateTitle() {
      const title = [this.f7params.name] // ['openHAB']
      const navbarTitle = () => {
        return this.$$('.page-current .navbar .title')?.[0]?.textContent
      }

      // Some special cases where the title should be different
      if (this.currentPath.page) {
        title.unshift(useComponentsStore().page(this.currentPath.page?.$key)?.config?.label)
      } else if (this.currentPath.overview) {
        const config = useComponentsStore().page('overview')?.config
        const localizedTitle = this.t(`home.${this.currentPath.$key}.title`)
        title.unshift(config?.browserTitle || (config?.label === 'Overview' ? localizedTitle : config?.label))
      } else if (this.currentPath.locations || this.currentPath.equipment || this.currentPath.properties) {
        title.unshift(this.t(`home.${this.currentPath.$key}.title`))
      } else if (this.currentPath.settings?.addons && navbarTitle()) {
        // The navbar title on these pages starts with "Configure ....", so don't add "Settings" in front of it
        title.unshift(navbarTitle())
      } else {
        // Get the 3rd level path object
        // Example: '/settings/things/[uid]' -> {key: '[uid]', '[uid]': {$end: true}}
        let path = this.currentPath[this.currentPath.$key] // 2nd level
        path = path[path.$key] // 3rd level

        if (this.currentPath.settings?.pages) {
          // The url in Settings -> Pages section is /settings/pages/[pagetype]/[pageid]
          // We don't want [pagetype], so skip further down the path
          path = path[path.$key]
        } else if (this.currentPath.addons && path?.$key) {
          // The url in Add-ons section is /addons/[type]/[type]-[addonid]
          // We don't want [type] in the last segment
          path = { $key: path.$key.split('-')[1] || path.$key }
        }

        if (this.currentPath.settings?.services && navbarTitle()) {
          // Use a friendlier title for the services pages
          title.unshift(navbarTitle())
        } else {
          // Use the path segment, e.g. Item_Id, binding:thingtype:thingid, etc.
          title.unshift(path?.$key)
        }

        let currentSection = this.$$('.currentsection .item-title')?.[0]?.textContent
        // Add special cases where the page doesn't have a special entry in the left sidebar menu
        if (this.currentPath.settings?.transformations) {
          currentSection = 'Transformations'
        } else if (this.currentPath.settings?.persistence) {
          currentSection = 'Persistence'
        } else if (this.currentPath.settings?.sitemaps) {
          currentSection = 'Sitemaps'
        }
        title.unshift(currentSection)
      }
      document.title = title.filter((t) => t).join(' - ')
    },
    sectionChevron(section) {
      if (this.currentPath[section]) {
        // if we're inside the section, don't show a chevron because the current section cannot be collapsed
        return null
      }

      return this.isOpen(section) ? 'chevron_up' : 'chevron_down'
    },
    isOpen(section) {
      if (this.currentPath[section]) {
        return true
      }

      return !!this.openSections[section]
    },
    toggleSection(section, ev) {
      if (ev) {
        ev.stopPropagation()
        if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation()
      }
      this.openSections = this.openSections || {}
      this.openSections[section] = !this.isOpen(section)
    },
    collapseAllSections() {
      this.openSections = {}
    },
    handleSidebarClick(ev) {
      // Collapse all sections when clicking in another section / link
      if (ev.target.closest('.section-toggle')) return
      if (ev.target.closest('[data-sidebar-ignore-collapse]')) return
      if (ev.target.closest('.list-item a, a[href]')) {
        // avoid flicker (collapse + reopen)
        setTimeout(this.collapseAllSections, 30)
        if (useUIOptionsStore().visibleBreakpointDisabled) {
          f7.panel.get('left')?.close()
        }
      }
    }
  },
  created() {
    this.AddonIcons = AddonIcons
    this.AddonTitles = AddonTitles
    // Support for native wrappers like Android or IOS (supersedes OHApp)
    this._host = useHostApp({
      version: buildInfo.version,
      menu: () => this.hostMenuState,
      auth: () => (this.ready ? hostAuthState(this.userStore) : null),
      openModal: this.handleCommand,
      unlock: () => {
        if (this.loggedIn) return false
        this.authorize()
        return true
      }
    })

    // load 2-way communication for native (legacy) wrappers
    // newer versions of our mobile apps should use the OHBridge
    if (window.OHApp) {
      // tell the app to go fullscreen (if the OHApp is supported)
      if (typeof window.OHApp.goFullscreen === 'function') {
        try {
          window.OHApp.goFullscreen()
        } catch {}
        // expose external calls
        window.MainUI = {
          handleCommand: this.handleCommand
        }
      }
    }

    const refreshToken = this.getRefreshToken()
    if (refreshToken) {
      this.refreshAccessToken()
        .then(() => {
          this.loggedIn = true
          this.init = true
        })
        .catch((err) => {
          console.warn('Error while using the stored refresh_token to get a new access_token: ' + err + '. Logging out & cleaning session.')
          this.cleanSession()
          this.init = true
        })
    } else {
      this.init = true
    }
  },
  mounted() {
    f7ready(async (f7) => {
      this.$f7dim.width = f7.width
      this.$f7dim.height = f7.height

      this.updateThemeOptions()

      this.tryExchangeAuthorizationCode()
        .then((user) => {
          this.loggedIn = true
          this.loadData()
        })
        .catch((err) => {
          if (err) {
            f7.dialog.alert('An error occurred while getting authorization: ' + err)
          } else {
            // we're just not signed in
            const refreshToken = this.getRefreshToken()
            this.loadData().then(() => {
              if (!refreshToken && useRuntimeStore().apiEndpoint('ui') && !useComponentsStore().page('overview')) {
                // as there is no overview page, assume the setup wizard hasn't run yet so launch it right away
                this.authorize(true)
              }
            })
          }
        })

      f7.on('routeChange', (route) => {
        // Keep App.vue's reactive currentUrl in sync with Framework7's router
        // in case some router updates don't trigger the 'routeUrlUpdate' event.
        if (route && route.url) {
          this.updateUrl(route.url)
          nextTick(this.updateTitle)
        }
      })

      f7.on('pageBeforeIn', (page) => {
        if (page.route && page.route.url) {
          // console.log('pageBeforeIn: current URL:', page.route.url)
          this.updateUrl(page.route.url)
          // Hide the dock immediately when entering the log-viewer page so it doesn't
          // overlap the full-page viewer. (Re-showing on exit is handled in pageAfterIn
          // to avoid mounting the dock mid-transition and breaking F7's router.)
          if (page.route.url.includes('/log-viewer/')) {
            this.logViewerPageActive = true
          }
          if (page.route.query.hideLeftPanel === 'true') {
            f7.panel.get('left').disableVisibleBreakpoint()
          }
        }
      })

      f7.on('pageAfterIn', (page) => {
        // console.log('pageAfterIn: current URL:', page.route.url)
        // console.log('Full route object:', page.route)

        // Fix for back button issue: When redirected from '/' to '/overview/',
        // sometimes F7's router history may be empty and the back button doesn't work at first.
        const router = f7.views.main?.router
        if (router && router.history.length === 0 && page.route?.url) {
          router.history.push(page.route.url)
        }

        // Update logViewerPageActive after the transition so the dock is only shown/hidden
        // once the page is fully in view. This prevents the dock from mounting mid-transition
        // when navigating back from log-viewer, which would interfere with F7's router.
        if (page.route?.url !== undefined) {
          this.logViewerPageActive = page.route.url.includes('/log-viewer/')
        }

        nextTick(this.updateTitle)
      })

      // needed by updateCurrentUrl() inside addon-store onTabShow()
      f7.on('routeUrlUpdate', (newRoute, router) => {
        // console.log('Route URL updated:', newRoute.url)
        this.updateUrl(newRoute.url)
        nextTick(this.updateTitle)
      })

      this._host.start()

      f7.on('sidebarRefresh', () => {
        this.loadData()
      })

      f7.on('localeChange', () => {
        this.loadData()
      })

      f7.on('addonChange', () => {
        this.loadData()
      })

      f7.on('toggleDeveloperDock', () => {
        console.log('toggling developer dock')
        this.toggleDeveloperDock()
      })

      f7.on('toggleLogDock', () => {
        this.toggleLogDock()
      })

      f7.on('toggleLogDockFullscreen', () => {
        this.toggleLogDockFullscreen()
      })

      f7.on('selectDeveloperDock', (opts) => {
        this.selectDeveloperDock(opts)
      })

      f7.on('smartSelectOpened', (smartSelect) => {
        if (smartSelect && smartSelect.searchbar && this.$device.desktop) {
          smartSelect.searchbar.$inputEl.focus()
        }
      })

      f7.on('resize', () => {
        this.$f7dim.width = f7.width
        this.$f7dim.height = f7.height
        this.refreshLogDockLayout()
      })

      f7.on('triggerDialog', () => {
        this.triggerDialog()
      })

      if (window) {
        window.addEventListener('keydown', this.keyDown)
        window.addEventListener('resize', this.avoidLogDockOverflow)
      }

      this._panelLayoutListener = () => {
        requestAnimationFrame(() => this.refreshLogDockLayout())
      }
      document.addEventListener('panel:open', this._panelLayoutListener)
      document.addEventListener('panel:close', this._panelLayoutListener)
      document.addEventListener('panel:opened', this._panelLayoutListener)
      document.addEventListener('panel:closed', this._panelLayoutListener)
      document.addEventListener('panel:resize', this._panelLayoutListener)
      document.addEventListener('panel:breakpoint', this._panelLayoutListener)

      this.startEventSource()
      this.startAudioWebSocket()
    })
  },
  beforeUnmount() {
    if (window) {
      window.removeEventListener('keydown', this.keyDown)
      window.removeEventListener('resize', this.avoidLogDockOverflow)
      if (this._logDockResizeHandlers) {
        const { onMove, onUp, onCancel } = this._logDockResizeHandlers
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        this._logDockResizeHandlers = null
      }
    }

    if (this._panelLayoutListener) {
      document.removeEventListener('panel:open', this._panelLayoutListener)
      document.removeEventListener('panel:close', this._panelLayoutListener)
      document.removeEventListener('panel:opened', this._panelLayoutListener)
      document.removeEventListener('panel:closed', this._panelLayoutListener)
      document.removeEventListener('panel:resize', this._panelLayoutListener)
      document.removeEventListener('panel:breakpoint', this._panelLayoutListener)
      this._panelLayoutListener = null
    }
  }
}
</script>
