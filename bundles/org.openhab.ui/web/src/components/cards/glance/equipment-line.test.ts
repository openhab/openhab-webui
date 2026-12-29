import { describe, expect, it } from 'vitest'

import en from '@/assets/i18n/common/en.json'

import { cardDevices, equipmentLine } from './equipment-line'
import { contact, device, lamp, point } from './glance-fixtures'
import type { GlanceItem } from './glance-helpers'

/** The English text of the line for a card with this equipment. */
const line = (equipment: GlanceItem[], states: Record<string, string>) => {
  const l = equipmentLine(cardDevices(equipment), (name) => states[name] ?? '-')
  if (!l) return null
  const text = (en as Record<string, string>)[`home.cards.state.${l.key}`]
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(l.params[name]))
}

const openable = (name: string, semantics: string, ...points: GlanceItem[]) => device(name, semantics, points)
const position = (name: string, type = 'Rollershutter') => point(name, type, 'Point_Control', 'Property_Opening')
const power = (name: string, type = 'Switch') => point(name, type, 'Point_Control_Switch', 'Property_Power')

describe('the line of an equipment card', () => {
  const lamps = [lamp('A'), lamp('B'), lamp('C')]

  it('counts the devices that are on', () => {
    expect(line(lamps, { A_Light: 'ON', B_Light: 'OFF', C_Light: 'ON' })).toBe('2 of 3 on')
    expect(line(lamps, { A_Light: 'OFF', B_Light: 'OFF', C_Light: 'OFF' })).toBe('All off')
  })

  it('says it without a number for one device', () => {
    expect(line([lamps[0]], { A_Light: 'ON' })).toBe('On')
    expect(line([lamps[0]], { A_Light: 'OFF' })).toBe('Off')
  })

  it('says nothing before the states are there, and never "All off" with a state missing', () => {
    expect(line(lamps, {})).toBeNull()
    expect(line(lamps, { A_Light: 'OFF', B_Light: 'OFF', C_Light: 'UNDEF' })).toBeNull()
    expect(line(lamps, { A_Light: 'ON', B_Light: 'OFF', C_Light: 'NULL' })).toBe('1 on')
  })

  it('says nothing for a class without such a state, or without equipment', () => {
    expect(line([device('Cam', 'Equipment_Camera', [], [], 'Switch')], { Cam: 'ON' })).toBeNull()
    expect(line([], {})).toBeNull()
  })

  it('has a text for every form', () => {
    for (const kind of ['on', 'open', 'unlocked'])
      for (const form of ['some', 'atLeast', 'none', 'yes', 'no']) expect(en).toHaveProperty([`home.cards.state.${kind}.${form}`])
  })

  describe('lights', () => {
    const strip = device('Strip', 'Equipment_LightSource_LightStripe', [
      point('Strip_Color', 'Color', 'Point_Control', 'Property_Color'),
      point('Strip_Dim', 'Dimmer', 'Point_Control', 'Property_Brightness')
    ])

    it('counts a lamp with several Items once', () => {
      expect(line([strip, lamps[0]], { Strip_Color: '10,20,30', Strip_Dim: '30', A_Light: 'OFF' })).toBe('1 of 2 on')
    })

    it('takes a lamp as off when its color was never set or has no brightness', () => {
      expect(line([strip], { Strip_Color: 'NULL', Strip_Dim: '0' })).toBe('Off')
      expect(line([strip], { Strip_Color: '10,20,0.0', Strip_Dim: '0' })).toBe('Off')
    })

    it('does not take a number with another unit as a brightness', () => {
      const dusk = device('Dusk', 'Equipment_LightSource', [point('Dusk_Lux', 'Number:Illuminance', 'Point_Status', 'Property_Light')])
      expect(line([dusk], { Dusk_Lux: '120 lx' })).toBeNull()
    })

    it('counts the lamps and not the group they are in', () => {
      const group = device('Group', 'Equipment_LightSource', [], [lamps[0], lamps[1]])
      expect(line([group, lamps[0], lamps[1]], { A_Light: 'ON', B_Light: 'OFF' })).toBe('1 of 2 on')
    })

    it('counts a lamp that has a point of its own next to another lamp in it', () => {
      const outer = lamp('Outer', [lamps[0]])
      expect(line([outer, lamps[0]], { Outer_Light: 'ON', A_Light: 'OFF' })).toBe('1 of 2 on')
    })
  })

  describe('windows and doors', () => {
    it('does not call a window closed when one of its contacts is silent', () => {
      const w = openable('W', 'Equipment_Window', contact('W_Left'), contact('W_Right'))
      expect(line([w], { W_Left: 'CLOSED' })).toBeNull()
      expect(line([w], { W_Left: 'CLOSED', W_Right: 'CLOSED' })).toBe('Closed')
      expect(line([w], { W_Left: 'OPEN' })).toBe('Open')
    })

    it('leaves the lock of a door to the lock card', () => {
      const states = { D_Contact: 'CLOSED', D_Lock: 'ON', L_State: 'OPEN' }
      const lockState = point('D_Lock', 'Switch', 'Point_Status', 'Property_Opening_LockState')
      const lock = device('L', 'Equipment_Lock', [point('L_State', 'Contact', 'Point_Status', 'Property_Opening_LockState')])
      expect(line([device('D', 'Equipment_Door', [contact('D_Contact'), lockState], [lock])], states)).toBe('Closed')
      expect(line([openable('D', 'Equipment_Door', lockState)], states)).toBeNull()
    })

    it('does not read the position of a garage door or gate from the switch that moves it', () => {
      const relay = position('G_Relay', 'Switch')
      for (const semantics of ['Equipment_Door_GarageDoor', 'Equipment_Door_Gate']) {
        expect(line([openable('G', semantics, relay)], { G_Relay: 'OFF' })).toBeNull()
        expect(line([openable('G', semantics, relay, contact('G_Contact'))], { G_Relay: 'ON', G_Contact: 'CLOSED' })).toBe('Closed')
      }
      expect(line([openable('G', 'Equipment_Door_GarageDoor', position('G_Pos'))], { G_Pos: '30' })).toBe('Open')
    })

    it('reads a group of contacts that has a state of its own', () => {
      expect(line([device('W', 'Equipment_Window', [], [], 'Group:Contact')], { W: 'CLOSED' })).toBe('Closed')
      expect(line([device('W', 'Equipment_Window')], { W: 'NULL' })).toBeNull()
    })
  })

  it('takes a half closed blind as open, and reads no other number as a position', () => {
    const blind = openable('B', 'Equipment_WindowCovering_Blinds', position('B_Pos'))
    expect(line([blind], { B_Pos: '50' })).toBe('Open')
    expect(line([blind], { B_Pos: '100' })).toBe('Closed')
    expect(line([openable('B', 'Equipment_WindowCovering', position('B_Pos', 'Number'))], { B_Pos: '0' })).toBeNull()
  })

  describe('locks', () => {
    const lock = (type: string, relatesTo: string) => openable('L', 'Equipment_Lock', point('L_State', type, 'Point_Status', relatesTo))

    it('reads a state that says which way the lock is', () => {
      expect(line([lock('Contact', 'Property_Opening_LockState')], { L_State: 'OPEN' })).toBe('Unlocked')
      expect(line([lock('String', 'Property_Opening')], { L_State: 'LOCKED' })).toBe('Locked')
    })

    it('says nothing for ON and OFF, or for the door sensor of a lock', () => {
      expect(line([lock('Switch', 'Property_Opening_LockState')], { L_State: 'ON' })).toBeNull()
      expect(line([lock('Switch', 'Property_Opening_LockState')], { L_State: 'OFF' })).toBeNull()
      expect(line([lock('Contact', 'Property_Opening_OpenState')], { L_State: 'CLOSED' })).toBeNull()
    })
  })

  describe('climate, screens and speakers', () => {
    it('reads the power, a player and a fan level', () => {
      const a = device('A', 'Equipment_HVAC_AirConditioner', [power('A_Power')])
      expect(line([a, { ...a, name: 'B' }], { A_Power: 'ON' })).toBe('2 of 2 on')
      expect(line([device('F', 'Equipment_HVAC_Fan', [power('F_Power', 'Dimmer')])], { F_Power: '40' })).toBe('On')
      expect(line([device('S', 'Equipment_AudioVisual_Speaker', [], [], 'Player')], { S: 'PAUSE' })).toBe('Off')
    })

    it('does not take the temperature of a heating group as off', () => {
      expect(line([device('H', 'Equipment_HVAC', [], [], 'Group:Number:Temperature')], { H: '21.5 °C' })).toBeNull()
    })

    it('does not take a speaker that is part of a television as the television', () => {
      const bar = device('Bar', 'Equipment_AudioVisual_Speaker', [power('Bar_Power')])
      const tv = device('Tv', 'Equipment_AudioVisual_Display_Television', [power('Tv_Power')], [bar])
      expect(line([tv], { Tv_Power: 'OFF', Bar_Power: 'ON' })).toBe('Off')
    })
  })
})
