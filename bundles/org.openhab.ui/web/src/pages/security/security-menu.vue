<template>
  <f7-page class="page-security">
    <f7-navbar large>
      <oh-nav-content title="Security" :large="true" back-link-url="/" :f7router />
    </f7-navbar>

    <f7-block class="block-narrow after-big-title">
      <f7-row>
        <f7-col width="100" medium="50">
          <template v-for="section in sections" :key="section.id">
            <f7-block-title>{{ $t(section.titleKey) }}</f7-block-title>
            <f7-list media-list>
              <f7-list-item
                v-for="item in section.items"
                :key="item.id"
                media-item
                :title="$t(item.titleKey)"
                :footer="item.footerKey ? $t(item.footerKey) : undefined"
                :link="item.kind === 'link' ? item.link : undefined">
                <template #media>
                  <f7-icon :f7="item.icon" color="gray" />
                </template>
              </f7-list-item>
            </f7-list>
          </template>
        </f7-col>
      </f7-row>
    </f7-block>
  </f7-page>
</template>

<script setup lang="ts">
// --- Constants/Store/Types ---
import { computed } from 'vue'
import type { Router } from 'framework7'
import { getAdminMenuPageSections } from '@/js/admin-menu'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

// --- Defines ---
defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const runtimeStore = useRuntimeStore()

// --- Computed ---
const sections = computed(() => getAdminMenuPageSections('security', runtimeStore))
</script>
