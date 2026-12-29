import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import StatusBadge from './status-badge.vue'

const item = (name: string, semantics: string, rest = {}) => ({ name, metadata: { semantics: { value: semantics, config: {} } }, ...rest })

const badge = (type: string, element: object, states: Record<string, string>) =>
  mount(StatusBadge, {
    props: { type, element, store: new Proxy({}, { get: (_, name: string) => ({ state: states[name] ?? '-' }) }) },
    global: { stubs: { 'oh-icon': true, 'f7-icon': true } }
  })

describe('status-badge', () => {
  it('counts a lamp that has only a plain switch', () => {
    const lamp = item('Lamp', 'Equipment_LightSource_Lightbulb', { points: [item('Lamp_Power', 'Point_Control_Switch')], equipment: [] })
    const location = { equipment: [lamp], properties: [] }
    expect(badge('lights', location, { Lamp_Power: 'ON' }).get('.glance-label').text()).toBe('1')
    expect(badge('lights', location, { Lamp_Power: 'OFF' }).get('.glance-label').text()).toBe('0')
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
