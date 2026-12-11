<template>
  <f7-nav-left class="oh-nav-content">
    <f7-link
      v-if="device.desktop && menuIcon"
      class="menu-icon"
      icon-ios="f7:menu"
      icon-aurora="f7:menu"
      icon-md="material:menu"
      panel-open="left" />
    <f7-link v-if="!theme.md" icon-f7="chevron_left" :href="backLinkUrl" @click="back">
      {{ $f7dim.width > 500 ? backLink || t('dialogs.back') : null }}
    </f7-link>
    <f7-link v-else icon-f7="arrow_left_md" :href="backLinkUrl" @click="back" />
  </f7-nav-left>
  <!-- if large is enabled, we need both the normal and the large title, as the navbar might collapse when scrolling down -->
  <f7-nav-title>
    {{ title }}<span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
  </f7-nav-title>
  <f7-nav-title-large v-if="large">
    {{ title }}<span v-if="subtitle" class="subtitle">{{ subtitle }}</span>
  </f7-nav-title-large>
  <f7-nav-right>
    <voice-button />
    <top-status-bar />
    <developer-icons />
    <f7-link v-if="editable === false" icon-f7="lock_fill" icon-only tooltip="Not editable through the UI" />
    <template v-if="saveLink && (editable === undefined || editable === true)">
      <f7-link
        v-if="theme.md"
        :href="saveLinkUrl"
        @click="$emit('save')"
        :class="{ disabled: disableSaveLink }"
        icon-md="material:save"
        icon-only />
      <f7-link v-if="!theme.md" @click="$emit('save')" :class="{ disabled: disableSaveLink }">
        {{ saveLink }}
      </f7-link>
    </template>
    <slot name="right" />
  </f7-nav-right>
  <slot name="after" />
</template>

<style lang="stylus">
.aurora .navbar .oh-nav-content.left a + a
  margin-left: unset
.ios .navbar .oh-nav-content.left a + a
  margin-left: unset
.md .navbar .oh-nav-content.left a + a
  margin-left: unset
.navbar .oh-nav-content.left a.menu-icon
  margin-right: 10px
</style>

<script setup lang="ts">
/*
 * The oh-nav-content component provides the default content for <f7-navbar>.
 * It includes a (working - F7 doesn't work properly) back button, a title, and a prefilled <f7-nav-right>:
 * - a lock icon if editable is false
 * - a save button if saveLink is provided and editable is not false - a click on this button emits a 'save' event and navigates to the saveLinkUrl if configured
 * - additional content can be added into <f7-nav-right> through the right slot
 *
 * By setting the backLinkUrl property to null, the included back navigation can be disabled.
 * Instead, the 'back' event is emitted and navigation has to be implemented explicitly.
 *
 * To use it, simply put it as the first component into the f7-navbar.
 */
import { defineAsyncComponent } from 'vue'
import { f7, theme } from 'framework7-vue'
import type { Router } from 'framework7'
import DeveloperIcons from '@/components/developer/developer-icons.vue'
import VoiceButton from '@/components/voice/voice-button.vue'
import { backFromCurrentRoute } from '@/js/navigation'
import { useI18n } from 'vue-i18n'
const device = f7.device
const TopStatusBar = defineAsyncComponent(() => import('@/components/topbar/top-status-bar.vue'))

// --- Defines ---
const props = withDefaults(
  defineProps<{
    title: string
    subtitle?: string
    menuIcon?: boolean
    backLink?: string
    backLinkUrl?: string
    editable?: boolean
    saveLink?: string
    saveLinkUrl?: string
    disableSaveLink?: boolean
    large?: boolean
    f7router?: Router.Router
  }>(),
  {
    menuIcon: true,
    editable: undefined,
    large: false,
    disableSaveLink: false
  }
)

const emit = defineEmits(['back', 'save'])

defineSlots<{
  right(): any
  after(): any
}>()

// --- Composables ---
const { t } = useI18n({ useScope: 'local' })

// --- Methods ---
function back() {
  if (props.backLinkUrl) return
  if (props.backLinkUrl === null) {
    emit('back')
    return
  }
  const f7router: Router.Router = props.f7router || f7.views.main.router

  backFromCurrentRoute(f7router)

  /*
  const currentPath = f7router.currentRoute.path
  let previousPath : string | null = null
  for (let i = f7router.history.length - 1; i >= 0; i--) {
    const path = f7router.history[i]
    if (!path.startsWith(currentPath)) {
      previousPath = path
      break
    }
  }

  if (previousPath === null) {
    console.warn('No previous path found in history, falling back to root path.')
    previousPath = '/'
  }
  console.debug('Navigating back to previous path:', previousPath)
  f7router.history.pop()
  f7router.navigate(previousPath, { force: true })
  */
}
</script>
