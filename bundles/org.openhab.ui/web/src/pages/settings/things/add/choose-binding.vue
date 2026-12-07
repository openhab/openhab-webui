<template>
  <f7-page @page:afterin="onPageAfterIn">
    <f7-navbar>
      <oh-nav-content title="Choose Binding" back-link="Things" back-link-url="/settings/things/" :f7router />
      <f7-subnavbar v-show="initSearchbar" :inner="false">
        <f7-searchbar
          v-if="initSearchbar"
          ref="searchbar"
          class="searchbar-things"
          :init="initSearchbar"
          search-container=".binding-list"
          search-in=".item-title, .item-header, .item-footer, .binding-id-search"
          :disable-button="!theme.aurora" />
      </f7-subnavbar>
    </f7-navbar>

    <empty-state-placeholder
      v-if="ready && !bindings.length"
      icon="circle_grid_hex"
      title="things.nobindings.title"
      text="things.nobindings.text" />

    <f7-block class="block-narrow">
      <f7-col>
        <group-box title="Installed Bindings">
          <f7-list v-if="!ready" class="col" v-deferred>
            <f7-list-group>
              <f7-list-item
                v-for="n in 10"
                media-item
                :key="n"
                :class="`skeleton-text skeleton-effect-blink`"
                title="Label of the binding"
                header="BindingID"
                footer="This contains the description of the binding" />
            </f7-list-group>
          </f7-list>
          <f7-list v-else class="col binding-list">
            <f7-list-item
              v-for="binding in bindings"
              media-item
              :key="binding.uid"
              :link="binding.id"
              :title="binding.label"
              :badge="inbox.filter((e) => e.thingTypeUID.split(':')[0] === binding.id).length || undefined"
              badge-color="red"
              :footer="
                binding.description && binding.description.indexOf('<br>') >= 0 ? binding.description.split('<br>')[0] : binding.description
              ">
              <template #media>
                <addon-logo class="logo-square" :addon="binding" size="64" />
              </template>
              <template #after>
                <f7-icon f7="info_circle" style="margin-left: 4px" :tooltip="binding.uid" />
              </template>
              <span class="binding-id-search">{{ binding.id }}</span>
            </f7-list-item>
          </f7-list>
        </group-box>
      </f7-col>
    </f7-block>
    <f7-block v-if="runtimeStore.apiEndpoint('addons')" class="block-narrow">
      <f7-col v-if="bindings.length">
        <group-box>
          <f7-list>
            <f7-list-button color="theme-alt" title="Install More Bindings" @click="installBindings" />
          </f7-list>
        </group-box>
      </f7-col>
      <f7-row v-else-if="ready" class="display-flex justify-content-center">
        <f7-button large fill color="theme-alt" @click="installBindings"> Install Bindings </f7-button>
      </f7-row>
    </f7-block>
  </f7-page>
</template>

<style lang="stylus">
.binding-list
  .binding-id-search
    display none
  .logo-square
    background white
    border-radius 10%
    width 64px
    height 64px
    margin-left 3px
    display flex
    justify-content center
    align-items center
    .logo
      margin-left 0
      max-height 54px
      max-width 54px
</style>

<script>
import { nextTick } from 'vue'
import { theme } from 'framework7-vue'
import { mapStores } from 'pinia'

import EmptyStatePlaceholder from '@/components/empty-state-placeholder.vue'
import AddonLogo from '@/components/addons/addon-logo.vue'

import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

export default {
  components: {
    AddonLogo,
    EmptyStatePlaceholder
  },
  props: {
    f7router: Object
  },
  setup() {
    return { theme }
  },
  data() {
    return {
      ready: false,
      loading: false,
      initSearchbar: false,
      bindings: [],
      inbox: []
    }
  },
  computed: {
    ...mapStores(useRuntimeStore)
  },
  methods: {
    onPageAfterIn() {
      this.loading = true
      this.$oh.api.get('/rest/addons?serviceId=all&installedOnly=true').then((data) => {
        let installedBindings = data.filter((addon) => addon.type === 'binding' && addon.installed === true)
        this.bindings = installedBindings.sort((a, b) => a.label.localeCompare(b.label))
        this.loading = false
        this.initSearchbar = true
        this.ready = true
        nextTick(() => {
          if (this.$device.desktop && this.$refs.searchbar) {
            this.$refs.searchbar.$el.f7Searchbar.$inputEl[0].focus()
          }
        })
      })
      this.$oh.api.get('/rest/inbox?includeIgnored=false').then((data) => {
        this.inbox = data
      })
    },
    installBindings() {
      console.log('current route', this.f7router.currentRoute)
      this.f7router.navigate(
        {
          url: '/addons/binding/'
        },
        {
          props: {
            backLinkUrl: this.f7router.currentRoute.url
          }
        }
      )
    }
  }
}
</script>
