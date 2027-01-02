import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type App } from 'vue'

import * as api from '@/api'
import { ApiError } from '@/js/hey-api'
import { useBackups } from './useBackups'

vi.mock('@/api', () => ({ getBackups: vi.fn(), createBackup: vi.fn(), deleteBackup: vi.fn() }))

const backup = { name: 'openhab-backup-1.zip', created: '2026-12-26T12:00:00Z', size: 1, version: '5.4.0' }
const respondWith = (...responses: object[]) => {
  const mock = vi.mocked(api.getBackups)
  mock.mockReset()
  responses.forEach((response) => mock.mockResolvedValueOnce(response as never))
}

describe('useBackups', () => {
  const onJobFinished = vi.fn()
  let app: App
  let composable: ReturnType<typeof useBackups>

  beforeEach(() => {
    vi.useFakeTimers()
    onJobFinished.mockReset()
    app = createApp({
      setup() {
        composable = useBackups(onJobFinished)
        return () => null
      }
    })
    app.mount(document.createElement('div'))
  })

  afterEach(() => {
    app.unmount()
    vi.useRealTimers()
  })

  it('does not report or poll a job that finished before', async () => {
    respondWith({ folder: '/backups', backups: [backup], job: { state: 'COMPLETED', name: backup.name } })

    await composable.load()
    await vi.advanceTimersByTimeAsync(10000)

    expect(composable.backups.value).toEqual([backup])
    expect(composable.folder.value).toBe('/backups')
    expect(onJobFinished).not.toHaveBeenCalled()
    expect(api.getBackups).toHaveBeenCalledTimes(1)
  })

  it('follows a created backup until it has finished', async () => {
    respondWith({ backups: [], job: { state: 'RUNNING' } }, { backups: [backup], job: { state: 'COMPLETED', name: backup.name } })

    await composable.create()
    expect(composable.running.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    expect(composable.running.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)

    expect(composable.running.value).toBe(false)
    expect(composable.backups.value).toEqual([backup])
    expect(onJobFinished).toHaveBeenCalledExactlyOnceWith({ state: 'COMPLETED', name: backup.name })
    await vi.advanceTimersByTimeAsync(10000)
    expect(api.getBackups).toHaveBeenCalledTimes(2)
  })

  it('keeps following the job after a lost connection', async () => {
    respondWith()
    vi.mocked(api.getBackups)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ backups: [backup], job: { state: 'COMPLETED' } } as never)

    await composable.create()
    await vi.advanceTimersByTimeAsync(4000)

    expect(composable.running.value).toBe(false)
    expect(onJobFinished).toHaveBeenCalledOnce()
  })

  it('follows a backup that has been started somewhere else', async () => {
    vi.mocked(api.createBackup).mockRejectedValueOnce(new ApiError('Conflict', new Response(null, { status: 409 })))
    respondWith({ backups: [backup], job: { state: 'COMPLETED', name: backup.name } })

    await composable.create()
    expect(composable.running.value).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)

    expect(onJobFinished).toHaveBeenCalledOnce()
  })

  it('reports a backup that cannot be started', async () => {
    vi.mocked(api.createBackup).mockRejectedValueOnce(new ApiError('Forbidden', new Response(null, { status: 403 })))

    await expect(composable.create()).rejects.toThrow('Forbidden')
    expect(composable.running.value).toBe(false)
  })

  it('stops polling when the page is closed', async () => {
    respondWith()

    await composable.create()
    app.unmount()
    await vi.advanceTimersByTimeAsync(10000)

    expect(api.getBackups).not.toHaveBeenCalled()
  })
})
