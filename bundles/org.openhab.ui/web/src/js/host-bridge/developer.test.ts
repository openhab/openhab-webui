import { beforeEach, describe, expect, it, vi } from 'vitest'

const runtime = { showDeveloperDock: false, showLogDock: false, pagePath: '/overview/' }
const user = { admin: true }
const emit = vi.fn()

vi.mock('framework7-vue', () => ({ f7: { emit: (...args: unknown[]) => emit(...args) } }))
vi.mock('@/js/stores/useRuntimeStore', () => ({ useRuntimeStore: () => runtime }))
vi.mock('@/js/stores/useUserStore', () => ({ useUserStore: () => ({ isAdmin: () => user.admin }) }))

const { developerActions } = await import('./developer')

describe('developer buttons', () => {
  beforeEach(() => {
    Object.assign(runtime, { showDeveloperDock: false, showLogDock: false, pagePath: '/overview/' })
    user.admin = true
    emit.mockClear()
  })

  it('shows the log viewer to admins, and the developer dock only on wide screens', () => {
    expect(developerActions(800).map((a) => a.id)).toEqual(['log-viewer'])
    expect(developerActions(1280).map((a) => a.id)).toEqual(['developer-dock', 'log-viewer'])
    user.admin = false
    expect(developerActions(1280)).toEqual([])
  })

  it('leaves out the log viewer on its own page', () => {
    runtime.pagePath = '/developer/log-viewer?x=1'
    expect(developerActions(800)).toEqual([])
  })

  it('shows whether a dock is open, and toggles it', () => {
    runtime.showLogDock = true
    const [log] = developerActions(800)
    expect(log.icon).toEqual({ name: 'f7:square_list_fill' })
    log.run()
    expect(emit).toHaveBeenCalledWith('toggleLogDock')

    const [dock] = developerActions(1280)
    dock.run()
    expect(emit).toHaveBeenCalledWith('selectDeveloperDock', { dock: 'help', helpTab: 'current' })
  })
})
