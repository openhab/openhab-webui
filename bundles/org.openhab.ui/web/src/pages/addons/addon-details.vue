<template>
  <f7-page @page:beforein="onPageBeforeIn" @page:beforeout="onPageBeforeOut" ref="addondetails" class="page-addon-details">
    <f7-navbar :transparent="true" class="addon-details-nav">
      <oh-nav-content :title="addon?.label ?? ''" :back-link="backLinkTitle" :back-link-url="backLinkUrl" :f7router />
    </f7-navbar>
    <f7-block v-if="ready && addon" class="block-narrow addon-details">
      <f7-row>
        <f7-col class="margin-left">
          <div class="addon-header">
            <f7-link :href="docLinkUrl" external target="_blank">
              <addon-logo class="logo-container" :addon="addon" size="100" />
            </f7-link>
            <div class="addon-header-content">
              <div class="addon-header-title">
                {{ addon.label }}
              </div>
              <div v-if="addon.verifiedAuthor" class="addon-header-subtitle">
                {{ addon.author }}
                <f7-icon :color="uiOptionsStore.darkMode === 'dark' ? 'white' : 'theme-alt'" f7="checkmark_seal_fill" />
              </div>
              <div v-else-if="addon.properties && addon.properties.views" class="addon-header-subtitle">
                <addon-stats-line :addon="addon" :iconSize="15" />
              </div>
              <div class="addon-header-actions">
                <div v-if="showInstallActions">
                  <f7-preloader v-if="isPending(addon)" color="theme-alt" />
                  <f7-button
                    v-else-if="addon.installed"
                    class="install-button"
                    text="Remove"
                    color="red"
                    round
                    small
                    fill
                    @click="openAddonPopup" />
                  <f7-button
                    v-else
                    class="install-button"
                    :text="installableAddon(addon) ? 'Install' : 'Add'"
                    color="theme-alt"
                    round
                    small
                    fill
                    @click="openAddonPopup" />
                </div>
                <f7-link
                  v-if="showConfig"
                  icon-f7="gears"
                  tooltip="Configure add-on"
                  color="theme-alt"
                  :href="'/settings/addons/' + addonId"
                  round
                  small />
              </div>
            </div>
          </div>
        </f7-col>
      </f7-row>
      <f7-row>
        <f7-col>
          <f7-block v-if="descriptionReady" strong class="addon-description">
            <div v-show="descriptionExpanded" v-html="parsedDescription" class="addon-description-text" />
            <div v-show="!descriptionExpanded" v-html="addonDescription" class="addon-description-text" />
            <div v-show="!descriptionExpanded" class="text-align-right">
              <f7-link @click="descriptionExpanded = true"> more </f7-link>
            </div>
          </f7-block>
          <f7-block v-else class="skeleton-text skeleton-effect-blink" v-deferred>
            <p>
              Lorem ipsum dolor sit amet, an labore inermis est. Mel ut dicant tamquam commune, duo id accumsan eleifend tractatos, ius
              purto vitae fabulas cu. Te his vide omnis qualisque, in duo soluta persecuti instructior. Ex dicit detraxit voluptaria est.
              Aperiri reformidans comprehensam in vis.
            </p>
            <p>
              Quo quas rebum dicta ad, in erant eruditi vim. Mel no primis everti voluptatum, id utamur voluptatibus mea. Nam deseruisse
              expetendis cotidieque at, vis oratio utroque cu. Eu duo quod fuisset, ne fabulas hendrerit argumentum pro. Errem dictas his
              ea, eos interesset efficiantur ei.
            </p>
          </f7-block>
        </f7-col>
      </f7-row>
      <f7-row>
        <f7-col>
          <f7-block-title class="margin-left margin-bottom-half" medium> Information </f7-block-title>
          <addon-info-table v-if="ready && addon" :addon="addon" />
        </f7-col>
      </f7-row>
    </f7-block>
    <addon-details-sheet
      v-if="ready"
      :addon-id="realAddonId"
      :service-id="serviceId"
      :no-details="true"
      :opened="addonPopupOpened"
      @closed="addonPopupOpened = false"
      @install="installAddon"
      @uninstall="uninstallAddon" />
  </f7-page>
</template>

<style lang="stylus">
.theme-filled .addon-details-nav.navbar:not(.navbar-transparent-visible) .link
  color var(--f7-theme-color)
  transition color 0.3s
.theme-filled .addon-details-nav.navbar.navbar-transparent-visible .link
  color var(--f7-navbar-link-color)
  transition color 0.3s
.addon-details
  width calc(100%)
  .addon-header
    display flex
    align-items stretch
    .logo-container
      display flex
      justify-content center
      align-items center
      width 118px
      height 118px
      border-radius 10%
      margin-right var(--f7-block-padding-horizontal)
      flex-shrink 0
      background white
      border 1px solid rgba(0, 0, 0, 0.1)
      .logo
        max-width 100px
        max-height 100px
    @media (--media-SM-up)
      .logo-container
        width 191px
        height 191px
        .logo
          max-width 165px
          max-height 165px
    .addon-header-content
      display flex
      flex-direction column
      width calc(100% - 2*var(--f7-block-padding-horizontal))
      flex-shrink 10
      min-width 0
      line-height 27px
      .addon-header-title
        font-size 22px
        font-weight 600
      @media (--media-SM-up)
        .addon-header-title
          font-size 27px
          line-height normal
      .addon-header-subtitle
        font-size 16px
        font-weight 600
        color var(--f7-list-item-after-text-color)
        i
          font-size 16px
      @media (--media-SM-up)
        .addon-header-author
          font-size 20px
          i
            font-size 20px
    .addon-header-actions
      display flex
      justify-content space-between
      align-items center
      margin-top auto
      margin-bottom auto
      margin-right 15px
      .install-button
        --f7-button-text-transform uppercase
        padding-left 15px
        padding-right 15px
        font-size 16px
  .addon-description
    --f7-block-strong-bg-color transparent
    width calc(100%)
    --f7-theme-color var(--oh-theme-alt-color)
  .addon-description-text
    overflow-x clip
    .emoji
      height 1rem
    .lightbox-wrapper .meta
      display none
    pre
      overflow auto
      width calc(100% - 2*var(--f7-block-padding-horizontal-half))
      max-height 70vh
      color var(--f7-block-footer-text-color)
    img
      max-width calc(100%)
      height auto
      &[alt="logo"]
        display none
      &.lazy:not(.lazy-loaded)
        opacity 0
</style>

<script>
import { f7 } from 'framework7-vue'
import { mapStores } from 'pinia'

import AddonStoreMixin from './addon-store-mixin'
import AddonStatsLine from '@/components/addons/addon-stats-line.vue'
import AddonInfoTable from '@/components/addons/addon-info-table.vue'
import AddonLogo from '@/components/addons/addon-logo.vue'
import { AddonDocPaths, AddonTitles } from '@/assets/addon-store.ts'

import { useUIOptionsStore } from '@/js/stores/useUIOptionsStore'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'

import { marked } from 'marked'

export default {
  mixins: [AddonStoreMixin],
  components: {
    AddonLogo,
    AddonStatsLine,
    AddonInfoTable
  },
  props: {
    addonId: String,
    f7router: Object
  },
  data() {
    return {
      addon: null,
      ready: false,
      descriptionReady: false,
      parsedDescription: '',
      descriptionExpanded: false
    }
  },
  computed: {
    backLinkTitle() {
      return AddonTitles[this.addon?.type] || 'Add-on Store'
    },
    backLinkUrl() {
      return this.addon ? '/addons/' + this.addon.type : '/addons/'
    },
    showConfig() {
      return this.addon && this.addon.installed && (this.addon.configDescriptionURI || this.addon.loggerPackages?.length > 0)
    },
    realAddonId() {
      if (!this.addon) return null
      return this.addon.uid
    },
    serviceId() {
      if (!this.addon) return null
      return this.addon.uid.indexOf(':') > 0 ? this.addon.uid.substring(0, this.addon.uid.indexOf(':')) : undefined
    },
    addonDescription() {
      if (!this.descriptionReady) return null
      if (!this.addon) return null
      if (this.addon.description && (!this.addon.link || this.addon.link.indexOf('openhab.org/addons') < 0)) return this.addon.description
      if (this.parsedDescription) {
        const firstHeading = this.parsedDescription.match(/<h\d/m)
        if (firstHeading && firstHeading.index > 0) return this.parsedDescription.substring(0, firstHeading.index)
        return this.parsedDescription
      }
      return 'No description found'
    },
    docLinkUrl() {
      if (!this.addon) return ''
      if (this.serviceId && this.serviceId !== 'karaf') return this.addon.link ? this.addon.link : ''
      return (
        useRuntimeStore().websiteUrl +
        `/addons/${this.addon.type.replace('misc', 'integrations').replace('binding', 'bindings').replace('transformation', 'transformations')}` +
        `/${this.addon.id}`
      )
    },
    showInstallActions() {
      let splitted = this.addon.uid.split(':')
      return splitted.length < 2 || splitted[0] !== 'eclipse'
    },
    ...mapStores(useUIOptionsStore)
  },
  methods: {
    onPageBeforeIn() {
      this.ready = false
      this.load()
    },
    onPageBeforeOut() {
      this.stopEventSource()
    },
    load() {
      this.stopEventSource()
      let serviceId = null
      if (this.addonId.indexOf(':') > 0) {
        serviceId = this.addonId.substring(0, this.addonId.indexOf(':'))
      }
      this.$oh.api.get('/rest/addons/' + this.addonId + (serviceId ? '?serviceId=' + serviceId : '')).then((data) => {
        this.resetPending()
        this.addon = data
        this.ready = true
        this.processDescription()
        this.startEventSource()

        setTimeout(() => {
          f7.lazy.create('.page-addon-details')
        })
      })
    },
    async getSubBindingLinks(bindingId) {
      // fetch all bundles including all bindings
      const bundlesUrl = `https://api.github.com/repos/openhab/openhab-addons/contents/bundles?ref=main`
      const allBindings = await (await fetch(bundlesUrl)).json()

      // apply filter for sub-bundles
      const subBindingPrefix = `org.openhab.binding.${bindingId}.`
      const subBindings = allBindings.filter((b) => b.type === 'dir' && b.name.startsWith(subBindingPrefix))

      // map each sub-bundle to a Promise that fetches its README + extracts label
      return await Promise.all(
        subBindings.map(async (subBinding) => {
          const nameSuffix = subBinding.name.replace(`org.openhab.binding.`, ``)
          const rawTextUrl = `https://raw.githubusercontent.com/openhab/openhab-addons/main/bundles/${subBinding.name}/README.md`
          const displayUrl = `https://www.openhab.org/addons/bindings/${nameSuffix}`
          try {
            const text = await (await fetch(rawTextUrl)).text()
            const heading = text.match(/^# (.*)$/m)
            const label = heading ? heading[1].trim() : nameSuffix
            return `- [${label}](${displayUrl})\n` // create markdown link to read me
          } catch (e) {
            return `- _Failed to fetch README for ${nameSuffix} (${e})_\n`
          }
        })
      )
    },
    async processDescription() {
      if (this.addon.author === 'openHAB') {
        // assuming the add-on is official (distribution), try to fetch the documentation from GitHub
        const addonDocPath = AddonDocPaths[this.addon.type] ?? this.addon.type
        const docSrcUrl = `${useRuntimeStore().docSrcUrl}/addons/${addonDocPath}/${this.addon.id}`
        fetch(docSrcUrl + '/index.md')
          .then(async (readme) => {
            let text = await readme.text()

            const frontmatterSeparators = [...text.matchAll(/^---$/gm)]
            let body

            if (frontmatterSeparators.length !== 2) {
              body =
                '<p>The description is not available for this add-on.</p><h3>Debug Information</h3><blockquote>' + text + '</blockquote>'
            } else {
              const frontmatter = text.substring(4, frontmatterSeparators[1].index)
              text = text.substring(frontmatterSeparators[1].index + 4)

              // expand <!--list-subs--> placeholder
              const sourcePlaceHolder = /<!--\s*list-subs\s*-->/
              if (text.match(sourcePlaceHolder)) {
                let targetBulletList = '\n'
                const subBindingLinks = await this.getSubBindingLinks(this.addon.id)
                if (subBindingLinks.length === 0) {
                  targetBulletList += '- _This binding has no sub-bindings._\n'
                } else {
                  subBindingLinks.forEach((subBindingLink) => {
                    targetBulletList += subBindingLink
                  })
                }
                targetBulletList += '\n'
                text = text.replace(sourcePlaceHolder, targetBulletList)
              }

              // simply remove [[toc]] as expanding wastes too much space in dialog box
              text = text.replace(/\[\[toc\]\]/gi, '')

              // convert MD to HTML
              body = marked.parse(text)

              const normalizedDocLinkUrl = this.docLinkUrl ? this.docLinkUrl.replace(/\/?$/, '/') : ''

              // perform a few replaces on HTML body for Markdown readmes on GitHub
              body = body.replace(/<p>{% include base.html %}<\/p>\n/gm, '')
              body = body.replace(/<h1.*$/gm, '')
              body = body.replace(/<pre>/gm, '<div class="block block-strong no-padding"><pre class="padding-half">')
              body = body.replace(/<\/pre>/gm, '</pre></div>')
              body = body.replace(/<table>/gm, '<div class="data-table"><table>')
              body = body.replace(/<\/table>/gm, '</table></div>')
              body = body.replace(/<img src="doc/gm, '<img class="lazy lazy-fade-in" data-src="' + docSrcUrl + '/doc')
              body = body.replace(/<img src="contrib/gm, '<img class="lazy lazy-fade-in" data-src="' + docSrcUrl + '/contrib')
              body = body.replace(/<a href="([^"#][^"]*)"/gm, (match, href) => {
                const absoluteUrl = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href)
                const rootRelativeUrl = href.startsWith('/')
                const baseUrl = absoluteUrl
                  ? undefined
                  : rootRelativeUrl
                    ? useRuntimeStore().websiteUrl
                    : normalizedDocLinkUrl || 'http://localhost'
                const cleanUrl = new URL(href, baseUrl)
                cleanUrl.pathname = cleanUrl.pathname.replace(/\.md$/, '')

                const resolvedHref =
                  absoluteUrl || rootRelativeUrl || normalizedDocLinkUrl
                    ? cleanUrl.href
                    : `${cleanUrl.pathname.replace(/^\//, '')}${cleanUrl.search}${cleanUrl.hash}`

                return `<a class="external" target="_blank" href="${resolvedHref}"`
              })
            }

            this.parsedDescription = body
            this.descriptionReady = true
            setTimeout(() => {
              f7.lazy.create('.addon-description-text')
            })
          })
          .catch((err) => {
            this.parsedDescription =
              '<p>The description is unavailable for this add-on.</p><h3>Debug Information</h3><blockquote>' + err + '</blockquote>'
            this.descriptionReady = true
            setTimeout(() => {
              f7.lazy.create('.addon-description-text')
            })
          })
      } else {
        // perform a few replaces for Discourse "cooked" HTML
        let body = this.addon.detailedDescription ? this.addon.detailedDescription : ''
        body = body.replace(/<pre>/gm, '<div class="block block-strong no-padding"><pre class="padding-half">')
        body = body.replace(/<\/pre>/gm, '</pre></div>')
        body = body.replace(/<table>/gm, '<div class="data-table"><table>')
        body = body.replace(/<\/table>/gm, '</table></div>')
        body = body.replace(/<a class="lightbox" href="/gm, '<a class="external" target="_blank" href="')
        body = body.replace(/<a href="http/gm, '<a class="external" target="_blank" href="http')
        body = body.replace(/<img src="\/\/community-openhab-org/gm, '<img class="lazy lazy-fade-in" data-src="//community-openhab-org')
        this.parsedDescription = body
        this.descriptionReady = true
        setTimeout(() => {
          f7.lazy.create('.addon-description-text')
        })
      }
    }
  }
}
</script>
