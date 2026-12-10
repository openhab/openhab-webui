<template>
  <f7-page @page:afterin="onPageAfterIn">
    <f7-navbar>
      <oh-nav-content title="Health" back-link-url="/" :f7router />
    </f7-navbar>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-footer class="padding-horizontal">
          This page provides information about potential issues with your openHAB setup.
          <br />
          It is recommended to fix these issues to ensure a stable and reliable system.
        </f7-block-footer>
      </f7-col>
    </f7-block>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-list media-list>
          <f7-list-item
            v-for="check in checks"
            :key="check.id"
            media-item
            :link="check.link"
            :title="check.title"
            :badge="check.count > 0 ? check.count : undefined"
            :after="check.count > 0 ? undefined : check.count"
            :badge-color="check.count ? 'red' : 'theme-alt'"
            :footer="check.subtitle">
            <template #media>
              <f7-icon :f7="check.icon" color="gray" />
            </template>
          </f7-list-item>
        </f7-list>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<script>
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

export default {
  props: {
    f7router: Object
  },
  data() {
    return {
      objectsSubtitles: {
        thingStatus: 'Things that are not online or have gone offline from time to time',
        orphanLinks: 'Items pointing to non-existent thing channels or vica versa',
        semanticsProblems: 'Issues with semantic model configuration',
        persistenceProblems: 'Persistence configurations missing items or strategies'
      },
      thingStatusIssueCount: 0,
      orphanLinksCount: 0,
      semanticsProblemCount: 0,
      persistenceProblemsCount: 0,

      expandedTypes: {
        systemSettings: this.$f7dim.width >= 1450
      }
    }
  },
  computed: {
    apiEndpoints() {
      return useRuntimeStore().apiEndpoints
    },
    checks() {
      if (!this.apiEndpoints) return []
      const runtimeStore = useRuntimeStore()
      return [
        {
          id: 'things',
          endpoint: 'things/health',
          link: 'things/',
          title: 'Thing Status',
          icon: 'lightbulb',
          count: this.thingStatusIssueCount,
          subtitle: this.objectsSubtitles.thingStatus
        },
        {
          id: 'orphanlinks',
          endpoint: 'links',
          link: 'orphanlinks/',
          title: 'Orphan Links',
          icon: 'link',
          count: this.orphanLinksCount,
          subtitle: this.objectsSubtitles.orphanLinks
        },
        {
          id: 'semantics',
          endpoint: 'items',
          link: 'semantics/',
          title: 'Semantic Model Conflicts',
          icon: 'list_bullet_indent',
          count: this.semanticsProblemCount,
          subtitle: this.objectsSubtitles.semanticsProblems
        },
        {
          id: 'persistence',
          endpoint: 'persistence',
          link: 'persistence/',
          title: 'Persistence Problems',
          icon: 'download_circle',
          count: this.persistenceProblemsCount,
          subtitle: this.objectsSubtitles.persistenceProblems
        }
      ].filter((check) => runtimeStore.apiEndpoint(check.endpoint))
    }
  },
  watch: {
    apiEndpoints() {
      this.loadCounters()
    }
  },
  methods: {
    loadCounters() {
      if (!this.apiEndpoints) return
      if (useRuntimeStore().apiEndpoint('things/health')) {
        this.$oh.api.get('/rest/things/health').then((data) => {
          this.thingStatusIssueCount = data.issueCount || 0
        })
      }
      if (useRuntimeStore().apiEndpoint('links')) {
        this.$oh.api.get('/rest/links/orphans').then((data) => {
          this.orphanLinksCount = data.length || 0
        })
      }
      if (useRuntimeStore().apiEndpoint('items')) {
        this.$oh.api.get('/rest/items/semantics/health').then((data) => {
          this.semanticsProblemCount = data.length || 0
        })
      }
      if (useRuntimeStore().apiEndpoint('persistence')) {
        this.$oh.api.get('/rest/persistence/health').then((data) => {
          this.persistenceProblemsCount = data.length || 0
        })
      }
    },
    onPageAfterIn() {
      this.loadCounters()
    }
  }
}
</script>
