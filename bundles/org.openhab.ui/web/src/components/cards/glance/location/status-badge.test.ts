import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useStatesStore } from '@/js/stores/useStatesStore'
import StatusBadge from './status-badge.vue'

const item = (name: string, semantics: string, rest = {}) => ({ name, metadata: { semantics: { value: semantics, config: {} } }, ...rest })

const badge = (type: string, element: object, states: Record<string, string>) => {
  const store = useStatesStore()
  for (const [name, state] of Object.entries(states)) store.setItemState(name, { state, type: '-' })
  return mount(StatusBadge, {
    props: { type, element, store: store.trackedItems },
    global: { stubs: { 'oh-icon': true, 'f7-icon': true } }
  })
}

describe('status-badge', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('counts a lamp that has only a plain switch', () => {
    const lamp = item('Lamp', 'Equipment_LightSource_Lightbulb', { points: [item('Lamp_Power', 'Point_Control_Switch')], equipment: [] })
    const location = { equipment: [lamp], properties: [] }
    expect(badge('lights', location, { Lamp_Power: 'ON' }).get('.glance-label').text()).toBe('1')
    expect(badge('lights', location, { Lamp_Power: 'OFF' }).get('.glance-label').text()).toBe('0')
  })

  it('counts such a lamp next to a lamp with a light point', () => {
    const config = { relatesTo: 'Property_Light' }
    const lightPoint = { name: 'Other_Light', metadata: { semantics: { value: 'Point_Control_Switch', config } } }
    const lamps = [
      item('Lamp', 'Equipment_LightSource_Lightbulb', { points: [item('Lamp_Power', 'Point_Control_Switch')], equipment: [] }),
      item('Other', 'Equipment_LightSource_Lightbulb', { points: [lightPoint], equipment: [] })
    ]
    const states = { Lamp_Power: 'ON', Other_Light: 'ON' }
    expect(badge('lights', { equipment: lamps, properties: [] }, states).get('.glance-label').text()).toBe('2')
  })

  it('counts an alarm that is placed on the location itself', () => {
    const smoke = item('Smoke', 'Point_Alarm')
    expect(
      badge('alarms', { equipment: [], properties: [smoke] }, { Smoke: 'ON' })
        .get('.alarm-badge')
        .text()
    ).toBe('1')
  })
})
