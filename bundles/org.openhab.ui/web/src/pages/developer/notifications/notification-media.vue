<template>
  <div ref="rootRef" class="notification-media" :class="{ full }">
    <img v-if="src" :src="src" :alt="alt" @click="$emit('open')" />
    <div v-else-if="failed" class="notification-media-missing">
      <f7-icon f7="photo" size="20" color="gray" />
    </div>
    <div v-else class="notification-media-loading skeleton-block skeleton-effect-wave" />
  </div>
</template>

<style lang="stylus">
.notification-media
  width 64px
  height 64px
  flex-shrink 0
  border-radius 8px
  overflow hidden
  background var(--f7-list-item-divider-bg-color)
  img
    width 100%
    height 100%
    object-fit cover
    cursor zoom-in
  .notification-media-loading,
  .notification-media-missing
    width 100%
    height 100%
    display flex
    align-items center
    justify-content center
  &.full
    width 100%
    height auto
    min-height 120px
    img
      height auto
      max-height 70vh
      object-fit contain
      cursor default
</style>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

import api from '@/js/openhab/api'
import { cachedMedia, rememberMedia } from './media-cache'

const props = withDefaults(defineProps<{ id: string; alt?: string; full?: boolean }>(), { alt: '', full: false })
defineEmits(['open'])

const rootRef = ref<HTMLElement | null>(null)
const src = ref<string | null>(null)
const failed = ref(false)
let observer: IntersectionObserver | null = null

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(reader.result as string)
    reader.readAsDataURL(blob)
  })
}

// Fetched through the API helper so the request carries the user's credentials. The result is a data URL,
// because the Content Security Policy does not allow blob: URLs for images.
async function load() {
  const cached = cachedMedia(props.id)
  if (cached) {
    src.value = cached
    return
  }
  try {
    const blob = (await api.getPlain(`/rest/openhabcloud/notifications/${encodeURIComponent(props.id)}/media`, null, null, 'blob')) as Blob
    const dataUrl = await toDataUrl(blob)
    rememberMedia(props.id, dataUrl)
    src.value = dataUrl
  } catch {
    failed.value = true
  }
}

onMounted(() => {
  if (props.full || typeof IntersectionObserver === 'undefined' || !rootRef.value) {
    load()
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer?.disconnect()
        observer = null
        load()
      }
    },
    { rootMargin: '200px' }
  )
  observer.observe(rootRef.value)
})

onBeforeUnmount(() => observer?.disconnect())
</script>
