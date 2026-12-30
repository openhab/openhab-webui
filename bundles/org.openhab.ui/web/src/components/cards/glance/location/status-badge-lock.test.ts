import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useStatesStore } from '@/js/stores/useStatesStore'
import StatusBadge from './status-badge.vue'

const lock = (name: string) => ({
  name,
  metadata: { semantics: { value: 'Equipment_Lock', config: {} } },
  points: [
    { name: `${name}_State`, metadata: { semantics: { value: 'Point_Status', config: { relatesTo: 'Property_Opening_LockState' } } } }
  ],
  equipment: []
})

/** What the badge shows for locks with these states: the icon it draws and the count next to it, or null when it is hidden. */
function badge(...states: (string | undefined)[]) {
  const store = useStatesStore()
  const names = states.map((_, i) => `Lock${i}`)
  states.forEach((state, i) => state !== undefined && store.setItemState(`Lock${i}_State`, { state, type: '-' }))
  const wrapper = mount(StatusBadge, {
    props: { type: 'lock', element: { equipment: names.map(lock), properties: [] }, store: store.trackedItems },
    global: { stubs: { 'oh-icon': { props: ['icon', 'state'], template: '<i :data-state="state" />' } } }
  })
  if ((wrapper.element as HTMLElement).style.display === 'none') return null
  const icons = wrapper.findAll('i').map((i) => i.attributes('data-state'))
  return [...icons, wrapper.get('.glance-label').text()].join(' ')
}

describe('status-badge of locks', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it.each(['ON', 'OPEN', 'UNLOCKED', 'unlocked'])('is open for %s', (state) => {
    expect(badge(state)).toBe('open 1')
  })

  it.each(['OFF', 'CLOSED', 'LOCKED', 'locked'])('is closed for %s', (state) => {
    expect(badge(state)).toBe('closed 0')
  })

  it.each(['NULL', 'UNDEF', 'UNKNOWN', undefined])('is hidden for %s', (state) => {
    expect(badge(state)).toBeNull()
  })

  it('is closed only when every lock is known', () => {
    expect(badge('LOCKED', 'CLOSED')).toBe('closed 0')
    expect(badge('LOCKED', 'NULL')).toBeNull()
  })

  it('counts an open lock next to an unknown one', () => {
    expect(badge('UNLOCKED', 'NULL', 'OPEN')).toBe('open 2')
  })
})
