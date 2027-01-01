import { describe, expect, it } from 'vitest'

import { contact, device, lamp, point } from './glance-fixtures'
import type { GlanceItem } from './glance-helpers'
import { isActiveState, statusPoints, type StatusType } from './status-points'

const names = (type: StatusType, equipment: GlanceItem[], properties: GlanceItem[] = []) =>
  statusPoints(type, { equipment, properties }).map((p) => p.name)

describe('statusPoints', () => {
  it('finds the light points of a location and of its equipment, also in sub-equipment', () => {
    const loose = point('Shelf', 'Dimmer', 'Point_Control', 'Property_Brightness')
    const group = device('Group', 'Equipment_LightSource', [], [lamp('Left'), lamp('Right')])
    expect(names('lights', [lamp('Ceiling'), group], [loose])).toEqual(['Shelf', 'Ceiling_Light', 'Left_Light', 'Right_Light'])
  })

  it('takes one point of a light source without a light property, the switch first, or else the Item itself', () => {
    const plain = device('Plain', 'Equipment_LightSource', [
      point('Scene', 'Number', 'Point_Control'),
      point('Power', 'Switch', 'Point_Control_Switch')
    ])
    expect(names('lights', [plain])).toEqual(['Power'])
    expect(names('lights', [device('Spot', 'Equipment_LightSource')])).toEqual(['Spot'])
  })

  it.each([
    ['windows', 'Equipment_Window'],
    ['doors', 'Equipment_Door'],
    ['doors', 'Equipment_Door_BackDoor'],
    ['garagedoors', 'Equipment_Door_GarageDoor'],
    ['blinds', 'Equipment_WindowCovering_Blinds'],
    ['lock', 'Equipment_Lock']
  ] as [StatusType, string][])('finds the opening points of %s on %s', (type, semantics) => {
    expect(names(type, [device('A', semantics, [contact('A_Contact')])])).toEqual(['A_Contact'])
    expect(names(type, [device('Bare', semantics)])).toEqual(['Bare'])
    expect(names(type, [lamp('L')])).toEqual([])
  })

  it('does not take a garage door as a door', () => {
    expect(names('doors', [device('A', 'Equipment_Door_GarageDoor', [contact('A_Contact')])])).toEqual([])
  })

  it.each([
    ['climate', 'Equipment_HVAC_AirConditioner'],
    ['screens', 'Equipment_AudioVisual_Screen'],
    ['screens', 'Equipment_AudioVisual_Display_Television'],
    ['projectors', 'Equipment_AudioVisual_Display_Projector'],
    ['speakers', 'Equipment_AudioVisual_Speaker']
  ] as [StatusType, string][])('finds the power points of %s on %s', (type, semantics) => {
    const e = device('A', semantics, [
      point('Power', 'Switch', 'Point_Control_Switch', 'Property_Power'),
      point('Volume', 'Dimmer', 'Point_Control', 'Property_SoundVolume')
    ])
    expect(names(type, [e])).toEqual(['Power'])
  })

  it('finds batteries, presence and alarms on the location and on its equipment', () => {
    const e = device('Sensor', 'Equipment_Sensor', [
      point('Low', 'Switch', 'Point_Status', 'Property_LowBattery'),
      point('Motion', 'Switch', 'Point_Status', 'Property_Motion'),
      point('Smoke', 'Switch', 'Point_Alarm', 'Property_Smoke')
    ])
    const loose = [point('Present', 'Switch', 'Point_Status', 'Property_Presence'), point('Leak', 'Switch', 'Point_Alarm')]
    expect(names('battery', [e], loose)).toEqual(['Low'])
    expect(names('presence', [e], loose)).toEqual(['Present', 'Motion'])
    expect(names('alarms', [e], loose)).toEqual(['Leak', 'Smoke'])
  })
})

describe('isActiveState', () => {
  it.each([
    ['lights', 'ON', true],
    ['lights', '0', false],
    ['lights', '40', true],
    ['lights', '120,100,0', false],
    ['lights', '120,100,50', true],
    ['blinds', '0', true],
    ['blinds', '100', false],
    ['speakers', 'PLAY', true],
    ['speakers', 'PAUSE', false],
    ['windows', 'OPEN', true],
    ['windows', 'CLOSED', false],
    ['windows', 'NULL', false]
  ] as [StatusType, string, boolean][])('%s %s is %s', (type, state, active) => {
    expect(isActiveState(type, state)).toBe(active)
  })
})
