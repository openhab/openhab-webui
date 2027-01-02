import { computed, onBeforeUnmount, ref } from 'vue'

import * as api from '@/api'
import { ApiError } from '@/js/hey-api'

const POLL_INTERVAL_MS = 2000

/**
 * Composable that provides the available backups and follows a running backup job until it has finished.
 *
 * @param onJobFinished called when a job that was running while this composable was in use has finished
 */
export function useBackups(onJobFinished: (job: api.BackupJob) => void) {
  const backups = ref<api.Backup[]>([])
  const folder = ref<string>('')
  const job = ref<api.BackupJob | null>(null)
  const running = computed<boolean>(() => job.value?.state === 'RUNNING')

  let pollTimer: ReturnType<typeof setTimeout> | undefined
  let disposed = false

  onBeforeUnmount(() => {
    disposed = true
    clearTimeout(pollTimer)
  })

  function schedulePoll() {
    clearTimeout(pollTimer)
    if (disposed) return
    pollTimer = setTimeout(() => {
      // The connection may be lost for a moment while the backup is still being created.
      load().catch(schedulePoll)
    }, POLL_INTERVAL_MS)
  }

  async function load() {
    const data = await api.getBackups()
    if (disposed) return

    const wasRunning = running.value
    backups.value = data?.backups ?? []
    folder.value = data?.folder ?? ''
    job.value = data?.job ?? null

    if (running.value) {
      schedulePoll()
    } else if (wasRunning && job.value) {
      onJobFinished(job.value)
    }
  }

  async function create() {
    try {
      await api.createBackup()
    } catch (error) {
      if (!(error instanceof ApiError && error.response.status === 409)) throw error
      // A backup has already been started somewhere else, which is followed instead.
    }
    job.value = { state: 'RUNNING', name: '', error: '', skippedFiles: [] }
    schedulePoll()
  }

  async function remove(name: string) {
    await api.deleteBackup({ name })
    await load()
  }

  return { backups, folder, job, running, load, create, remove }
}
