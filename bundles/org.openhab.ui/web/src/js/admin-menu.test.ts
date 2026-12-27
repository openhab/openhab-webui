import { describe, expect, it } from 'vitest'
import { getAdminSidebarCandidates, getDefaultAdminSidebarIds } from './admin-menu'

const runtime = (...endpoints: string[]) => ({ apiEndpoint: (e: string) => (endpoints.includes(e) ? `/rest/${e}` : null) })

describe('admin menu', () => {
  it('offers the notification history only when the server has it', () => {
    const ids = (r: ReturnType<typeof runtime>) => getAdminSidebarCandidates('developer', r).map((i) => i.id)
    expect(ids(runtime())).not.toContain('notifications')
    expect(ids(runtime('openhabcloud'))).toContain('notifications')
  })

  it('shows the notification history in the sidebar by default', () => {
    expect(getDefaultAdminSidebarIds('developer', runtime('openhabcloud'))).toContain('notifications')
  })
})
