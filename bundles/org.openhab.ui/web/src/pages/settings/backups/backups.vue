<template>
  <f7-page class="backups-page">
    <f7-navbar>
      <oh-nav-content title="Backups" back-link="Settings" back-link-url="/settings/" :f7router />
    </f7-navbar>

    <f7-block class="block-narrow">
      <f7-col>
        <f7-block-footer class="padding-horizontal">
          A backup contains the <code>conf</code> and <code>userdata</code> folders of openHAB. Data in an external database, such as
          InfluxDB, is not included. A backup can be restored with the restore script of openHAB.
          <f7-link external target="_blank" :href="`${websiteUrl}/docs/installation/linux.html#backup-and-restore`" text="Learn more" />
          <br />
          <br />
          <strong>Backups contain passwords and access tokens.</strong> Keep downloaded files in a safe place and do not share them.
        </f7-block-footer>
      </f7-col>
    </f7-block>

    <f7-block v-if="ready" class="block-narrow">
      <f7-col>
        <f7-list>
          <f7-list-button color="theme-alt" :class="{ disabled: running }" @click="createBackup">
            {{ running ? 'Creating backup...' : 'Create Backup' }}
          </f7-list-button>
        </f7-list>
        <f7-progressbar v-if="running" infinite />

        <f7-block v-if="job?.state === 'FAILED'" strong class="text-color-red">The last backup failed: {{ job.error }}</f7-block>
        <f7-block v-if="job?.skippedFiles?.length" strong>
          <div>{{ job.name }} does not contain these files, because they could not be read:</div>
          <div v-for="file in job.skippedFiles" :key="file">
            <code>{{ file }}</code>
          </div>
        </f7-block>

        <group-box title="Available Backups">
          <f7-list v-if="backups.length" media-list>
            <f7-list-item
              v-for="backup in backups"
              :key="backup.name"
              media-item
              :title="dayjs(backup.created).format('LLL')"
              :subtitle="[backup.version && `openHAB ${backup.version}`, formatSize(backup.size)].filter(Boolean).join(' · ')"
              :footer="backup.name">
              <template #after>
                <f7-preloader v-if="downloading === backup.name" />
                <f7-link
                  v-else
                  icon-f7="cloud_download"
                  tooltip="Download"
                  :class="{ disabled: downloading !== null }"
                  @click="downloadBackup(backup.name)" />
                <f7-link icon-f7="trash" color="red" tooltip="Delete" @click="deleteBackup(backup.name)" />
              </template>
            </f7-list-item>
          </f7-list>
          <f7-block v-else>There are no backups yet.</f7-block>
        </group-box>
        <f7-block-footer class="padding-horizontal">
          Backups are stored on the openHAB server in <code>{{ folder }}</code
          >. Download them to be protected against a failure of its disk.
        </f7-block-footer>
      </f7-col>
    </f7-block>
  </f7-page>
</template>

<style lang="stylus">
.backups-page
  .media-list .item-after
    gap 24px
</style>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Router } from 'framework7'
import dayjs from 'dayjs'
import LocalizedFormat from 'dayjs/plugin/localizedFormat'

import * as api from '@/api'
import { showConfirmDialog, showToast } from '@/js/dialog-promises'
import { getErrorMessage } from '@/js/hey-api'
import { useRuntimeStore } from '@/js/stores/useRuntimeStore'
import { formatSize } from './format-size'
import { useBackups } from './useBackups'

dayjs.extend(LocalizedFormat)

const { websiteUrl } = useRuntimeStore()

// --- Props ---
defineProps<{
  f7router: Router.Router
}>()

// --- Composables ---
const { backups, folder, job, running, load, create, remove } = useBackups((finishedJob) => {
  void showToast(finishedJob.state === 'COMPLETED' ? 'Backup created' : 'Backup failed')
})

// --- State ---
const ready = ref<boolean>(false)
const downloading = ref<string | null>(null)

// --- Lifecycle ---
onMounted(async () => {
  try {
    await load()
    ready.value = true
  } catch (error) {
    reportError('Failed to load backups', error)
  }
})

// --- Methods ---
function reportError(message: string, error: unknown) {
  void showToast(`${message}: ${getErrorMessage(error)}`)
  console.error(`${message}:`, error)
}

async function createBackup() {
  try {
    await create()
  } catch (error) {
    reportError('Failed to create backup', error)
  }
}

async function downloadBackup(name: string) {
  downloading.value = name
  try {
    // A backup can be larger than the memory of the browser, so the browser downloads it to a file by itself.
    const { token } = (await api.createBackupDownload({ name }))!
    const link = document.createElement('a')
    link.href = `/rest/backups/downloads/${token}`
    link.download = name
    link.click()
  } catch (error) {
    reportError('Failed to download backup', error)
  } finally {
    downloading.value = null
  }
}

async function deleteBackup(name: string) {
  if (!(await showConfirmDialog(`Delete ${name}? This cannot be undone.`, 'Delete Backup'))) return
  try {
    await remove(name)
    void showToast('Backup deleted')
  } catch (error) {
    reportError('Failed to delete backup', error)
  }
}
</script>
