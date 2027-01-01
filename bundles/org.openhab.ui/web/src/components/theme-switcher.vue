<template>
  <f7-block class="theme-switcher block-narrow">
    <group-box :title="t('about.theme')">
      <f7-row class="padding">
        <f7-col width="25" :class="['theme-picker', 'auto', { selected: theme === 'auto' }]" @click="switchTheme('auto')">
          <span class="text-color-gray"> {{ t('about.theme.auto') }}</span>
        </f7-col>
        <f7-col width="25" :class="['theme-picker', { selected: theme === 'md' }]" @click="switchTheme('md')">
          <span><f7-icon f7="logo_android" size="20" color="gray" /></span>
        </f7-col>
        <f7-col width="25" :class="['theme-picker', { selected: theme === 'ios' }]" @click="switchTheme('ios')">
          <span><f7-icon f7="logo_ios" size="25" color="gray" /></span>
        </f7-col>
        <f7-col width="25" :class="['theme-picker', { selected: theme === 'aurora' }]" @click="switchTheme('aurora')">
          <span><f7-icon f7="desktopcomputer" size="20" color="gray" /></span>
        </f7-col>
      </f7-row>
    </group-box>

    <group-box :title="t('about.darkMode')">
      <f7-row class="padding">
        <f7-col
          width="33"
          :class="['theme-picker', 'auto', { selected: uiOptionsStore.storedDarkMode === 'auto' }]"
          @click="uiOptionsStore.darkMode = 'auto'">
          <span class="text-color-gray">{{ t('about.darkMode.auto') }}</span>
        </f7-col>
        <f7-col
          width="33"
          :class="['theme-picker', 'bg-color-white', { selected: uiOptionsStore.storedDarkMode === 'light' }]"
          @click="uiOptionsStore.darkMode = 'light'">
          <span class="text-color-gray">{{ t('about.darkMode.light') }}</span>
        </f7-col>
        <f7-col
          width="33"
          :class="['theme-picker', 'bg-color-black', { selected: uiOptionsStore.storedDarkMode === 'dark' }]"
          @click="uiOptionsStore.darkMode = 'dark'">
          <span class="text-color-gray">{{ t('about.darkMode.dark') }}</span>
        </f7-col>
      </f7-row>
    </group-box>

    <group-box :title="t('about.navigationBarsStyle')">
      <f7-row class="padding">
        <f7-col
          width="50"
          :class="['nav-bars-picker', 'theme-picker', 'nav-bars-picker-empty', { selected: bars === 'light' }]"
          @click="bars = 'light'">
          <div class="demo-navbar" />
          <span class="text-color-gray">Light</span>
        </f7-col>
        <f7-col
          width="50"
          :class="['nav-bars-picker', 'theme-picker', 'nav-bars-picker-fill', { selected: bars === 'filled' }]"
          @click="bars = 'filled'">
          <div class="demo-navbar" />
          <span class="text-color-gray">Filled</span>
        </f7-col>
      </f7-row>
    </group-box>

    <group-box :title="t('about.miscellaneous')">
      <f7-list>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.home.navbar') }}</span>
          <f7-segmented class="home-navbar-selection">
            <f7-button
              v-for="navbarstyle in ['default', 'simple', 'large']"
              outline
              small
              :active="homeNavBar === navbarstyle"
              @click="homeNavBar = navbarstyle"
              :text="t('about.miscellaneous.home.navbar.' + navbarstyle)"
              :key="navbarstyle" />
          </f7-segmented>
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.home.background') }}</span>
          <f7-segmented class="home-navbar-selection">
            <f7-button
              v-for="background in ['default', 'standard', 'white']"
              outline
              small
              :active="homeBackground === background"
              @click="homeBackground = background"
              :text="t('about.miscellaneous.home.background.' + background)"
              :key="background" />
          </f7-segmented>
        </f7-list-item>
        <f7-list-item v-show="runtimeStore.apiEndpoint('habot')">
          <span>{{ t('about.miscellaneous.home.hideChatInput') }}</span>
          <f7-toggle v-model:checked="hideChatInput" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.theme.hideChatMenu') }}</span>
          <f7-toggle v-model:checked="hideChatMenu" />
        </f7-list-item>
        <f7-list-item v-show="userStore.isAdmin() && runtimeStore.apiEndpoint('openhabcloud')">
          <span>{{ t('about.miscellaneous.theme.hideNotificationsIcon') }}</span>
          <f7-toggle v-model:checked="hideNotificationsIcon" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.home.disableCardExpansionAnimation') }}</span>
          <f7-toggle v-model:checked="disableExpandableCardAnimation" />
        </f7-list-item>
        <f7-list-item v-if="!$device.desktop">
          <span>{{ t('about.miscellaneous.theme.disableLeftPanelSwipe') }}</span>
          <f7-toggle v-model:checked="disableLeftPanelSwipe" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.theme.disablePageTransition') }}</span>
          <f7-toggle v-model:checked="disablePageTransitionAnimation" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.theme.disableHideBarsOnScroll') }}</span>
          <f7-toggle v-model:checked="disableHideBarsOnScroll" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.miscellaneous.webaudio.enable') }}</span>
          <f7-toggle v-model:checked="webAudio" />
        </f7-list-item>
        <f7-list-group>
          <item-picker :label="t('about.miscellaneous.commandItem.title')" :multiple="false" :value="commandItem" @input="setCommandItem" />
        </f7-list-group>
      </f7-list>
    </group-box>

    <group-box :title="t('about.dialog')" class="dialog-options">
      <f7-list v-if="showDialogOptions">
        <f7-list-item>
          <span>{{ t('about.dialog.enable') }}</span>
          <f7-toggle v-model:checked="dialogEnabled" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.dialog.id') }}</span>
          <f7-input type="button" :value="dialogIdentifier" />
        </f7-list-item>
        <f7-list-group>
          <item-picker
            :label="t('about.dialog.listeningItem')"
            :multiple="false"
            :value="dialogListeningItem"
            @input="setDialogListeningItem" />
        </f7-list-group>
        <f7-list-group>
          <item-picker
            :label="t('about.dialog.locationItem')"
            :multiple="false"
            :value="dialogLocationItem"
            @input="setDialogLocationItem" />
        </f7-list-group>
        <f7-list-item>
          <span>{{ t('about.dialog.connectOnWindowEvent') }}</span>
          <f7-toggle v-model:checked="dialogConnectOnWindowEvent" />
        </f7-list-item>
        <f7-list-item>
          <span>{{ t('about.dialog.triggerOnConnect') }}</span>
          <f7-toggle v-model:checked="dialogTriggerOnConnect" />
        </f7-list-item>
        <f7-list-input
          :label="t('about.dialog.wakeWord')"
          :info="t('about.dialog.wakeWord.info')"
          type="select"
          :dropdown="false"
          :value="dialogWakeWord"
          @change="dialogWakeWord = $event.target.value">
          <option :value="noneWakeWord">{{ t('about.dialog.wakeWord.none') }}</option>
          <option v-for="wakeWord in builtinWakeWords" :key="wakeWord.id" :value="wakeWord.id">{{ wakeWord.label }}</option>
          <option :value="customWakeWord">{{ t('about.dialog.wakeWord.custom') }}</option>
        </f7-list-input>
        <f7-list-input
          v-if="dialogWakeWord === customWakeWord"
          :label="t('about.dialog.wakeWordUrl')"
          :info="t('about.dialog.wakeWordUrl.info')"
          type="text"
          placeholder="/static/microwakeword/hey_computer.json"
          :value="dialogWakeWordUrl"
          @change="dialogWakeWordUrl = $event.target.value" />
      </f7-list>
      <f7-list v-else>
        <f7-list-item>
          <span>{{ t('about.dialog.notAvailable') }}</span>
        </f7-list-item>
      </f7-list>
    </group-box>
  </f7-block>
</template>

<style lang="stylus">
.theme-switcher
  .row.padding
    box-sizing border-box

  .home-navbar-selection
    .button
      width auto
  .dialog-options
    .title-fixed .item-title
      width 200%
    .input-right input
      text-align right

.theme-picker
  cursor pointer
  height 100px
  padding 40px 20px
  border-radius 10px
  box-shadow 0px 5px 20px rgba(0,0,0,0.2)
  border 1px solid rgba(255,255,255,0.2)
  box-sizing border-box
  position relative
  display flex
  align-content center
  font-size 16px
  span
    width 100%
    text-align center
  i.f7-icons
    width 100%
    text-align center
  .checkbox
    position absolute
    left 10px
    bottom 10px

.theme-picker.selected, .nav-bars-picker.selected
  overflow visible

  &::after
    content ''
    position absolute
    top -6px
    left -6px
    right -6px
    bottom -6px
    border-radius inherit
    pointer-events none
    box-shadow: 0 0 0 3px var(--f7-theme-color)

.nav-bars-picker
  height 200px
  border-radius 10px
  box-shadow 0px 5px 20px rgba(0,0,0,0.2)
  cursor pointer
  position relative
  background var(--f7-page-bg-color)
  border 1px solid rgba(255,255,255,0.2)
  align-items center

.nav-bars-picker .checkbox
  position absolute
  left 10px
  bottom 10px

.nav-bars-picker .demo-navbar
  position absolute
  left 0
  width 100%
  height 30px
  top 0
  border-bottom 1px solid transparent
  // prevents the navbar from cutting into the parent's rounded corners
  // without using overflow: hidden on the parent, which would hide the selection shadow
  border-top-left-radius 9px
  border-top-right-radius 9px

.nav-bars-picker .demo-navbar:before
  content ''
  position absolute
  left 10px
  width 20px
  height 10px
  top 50%
  margin-top -5px

.nav-bars-picker .demo-navbar:after
  content ''
  position absolute
  right 10px
  width 20px
  height 10px
  top 50%
  margin-top -5px

.nav-bars-picker-empty .demo-navbar
  background #f7f7f8
  border-color rgba(0,0,0,0.1)

.dark .nav-bars-picker-empty .demo-navbar
  background #1b1b1b
  border-color #282829

.nav-bars-picker-empty .demo-navbar:before,
.nav-bars-picker-empty .demo-navbar:after
  background var(--f7-theme-color)

.nav-bars-picker-fill .demo-navbar
  background var(--f7-theme-color)

.nav-bars-picker-fill .demo-navbar:before,
.nav-bars-picker-fill .demo-navbar:after
  background #fff
</style>

<script>
import { mapStores, mapWritableState } from 'pinia'

import ItemPicker from '@/components/config/controls/item-picker.vue'

import { loadLocaleMessages } from '@/js/i18n'
import { useI18n } from 'vue-i18n'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { useUserStore } from '@/js/stores/useUserStore'
import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { BUILTIN_WAKE_WORDS, NONE_WAKE_WORD, CUSTOM_WAKE_WORD } from '@/js/voice/wakeword/wake-words'

export default {
  components: {
    ItemPicker
  },
  setup() {
    const { t, mergeLocaleMessage } = useI18n({ useScope: 'local' })
    loadLocaleMessages('theme-switcher', mergeLocaleMessage)
    return {
      t,
      builtinWakeWords: BUILTIN_WAKE_WORDS,
      noneWakeWord: NONE_WAKE_WORD,
      customWakeWord: CUSTOM_WAKE_WORD
    }
  },
  methods: {
    switchTheme(theme) {
      localStorage.setItem('openhab.ui:theme', theme)
      localStorage.removeItem('openhab.ui:theme.bars') // reset the bars to their default when switching themes
      location.reload()
    },
    setCommandItem(value) {
      localStorage.setItem('openhab.ui:commandItem', value)
      setTimeout(() => {
        location.reload()
      }, 50) // Delay reload, otherwise it doesn't work
    },
    setDialogListeningItem(value) {
      useUIOptionsStore().dialogListeningItem = value
    },
    setDialogLocationItem(value) {
      useUIOptionsStore().dialogLocationItem = value
    }
  },
  computed: {
    theme() {
      return localStorage.getItem('openhab.ui:theme') || 'auto'
    },
    commandItem() {
      return localStorage.getItem('openhab.ui:commandItem') || ''
    },
    showDialogOptions() {
      const getUserMediaSupported = !!(window.navigator && window.navigator.mediaDevices && window.navigator.mediaDevices.getUserMedia)
      return getUserMediaSupported && !!window.AudioContext && !!window.crypto
    },
    ...mapStores(useRuntimeStore, useUIOptionsStore, useUserStore),
    ...mapWritableState(useUIOptionsStore, [
      'disableLeftPanelSwipe',
      'disablePageTransitionAnimation',
      'disableHideBarsOnScroll',
      'bars',
      'homeNavBar',
      'homeBackground',
      'hideChatInput',
      'hideChatMenu',
      'hideNotificationsIcon',
      'disableExpandableCardAnimation',
      'webAudio',
      'dialogEnabled',
      'dialogIdentifier',
      'dialogListeningItem',
      'dialogLocationItem',
      'dialogConnectOnWindowEvent',
      'dialogTriggerOnConnect',
      'dialogWakeWord',
      'dialogWakeWordUrl'
    ])
  }
}
</script>
