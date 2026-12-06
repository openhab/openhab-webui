import { describe, expect, it } from 'vitest'

import { bestCard, buildEntries, celsiusOf, isActive, percentOf, summarize, type HouseModel, type HouseNode } from './house-status'

function node(name: string, value: string, extra: Partial<HouseNode> & { relatesTo?: string; type?: string } = {}): HouseNode {
  const { relatesTo, ...rest } = extra
  return { name, label: name, type: 'Switch', metadata: { semantics: { value, config: relatesTo ? { relatesTo } : {} } }, ...rest }
}

function attach(parent: HouseNode, children: HouseNode[], key: 'points' | 'equipment'): HouseNode[] {
  parent[key] = [...(parent[key] ?? []), ...children]
  children.forEach((c) => (c.modelPath = [...(parent.modelPath ?? []), parent]))
  return children
}

function house() {
  const living = node('Living', 'Location_Indoor_Room_LivingRoom', { label: 'Living room', type: 'Group' })
  const garden = node('Garden', 'Location_Outdoor_Garden', { label: 'Garden', type: 'Group' })
  const equipment: HouseNode[] = []
  const properties: HouseNode[] = []
  const add = (loc: HouseNode, label: string, value: string, points: [string, string, string, string][]) => {
    const e = node('E_' + label, value, { label, type: 'Group' })
    attach(loc, [e], 'equipment')
    const pts = attach(
      e,
      points.map(([name, v, type, rel]) => node(name, v, { type, relatesTo: rel || undefined })),
      'points'
    )
    equipment.push(e)
    properties.push(...pts.filter((p) => p.metadata?.semantics?.config?.relatesTo))
    return e
  }
  add(living, 'Ceiling', 'Equipment_LightSource_Lightbulb', [
    ['L1_switch', 'Point_Control_Switch', 'Switch', 'Property_Light'],
    ['L1_dim', 'Point_Control', 'Dimmer', 'Property_Brightness']
  ])
  add(living, 'Lamp', 'Equipment_LightSource_Lightbulb', [['L2', 'Point_Control', 'Dimmer', 'Property_Light']])
  add(living, 'Plug', 'Equipment_PowerOutlet', [
    ['P1_power', 'Point_Control', 'Switch', 'Property_Power'],
    ['P1_watts', 'Point_Measurement', 'Number:Power', 'Property_Power']
  ])
  add(living, 'Window', 'Equipment_Window', [['W1', 'Point_Status', 'Contact', 'Property_Opening']])
  add(living, 'Door', 'Equipment_Door_FrontDoor', [['D1', 'Point_Status', 'Contact', 'Property_Opening']])
  add(living, 'Lock', 'Equipment_Lock', [['K1', 'Point_Status', 'Contact', 'Property_Opening']])
  add(garden, 'Gate', 'Equipment_Door_Gate', [['G1', 'Point_Status', 'Contact', 'Property_Opening']])
  add(garden, 'Garage', 'Equipment_Door_GarageDoor', [['GD1', 'Point_Status', 'Contact', 'Property_Opening']])
  add(living, 'Airco', 'Equipment_HVAC_AirConditioner', [['A1', 'Point_Control_Switch', 'Switch', 'Property_Power']])
  add(living, 'Radiator', 'Equipment_HVAC_RadiatorControl', [['H1', 'Point_Control', 'Switch', 'Property_Heating']])
  add(living, 'Boiler', 'Equipment_HVAC_Boiler', [
    ['B1_heat', 'Point_Control', 'Switch', 'Property_Heating'],
    ['B1_temp', 'Point_Measurement', 'Number:Temperature', 'Property_Temperature']
  ])
  add(living, 'Sensor', 'Equipment_Sensor_TemperatureSensor', [
    ['T1', 'Point_Measurement', 'Number:Temperature', 'Property_Temperature'],
    ['Hum1', 'Point_Measurement', 'Number:Dimensionless', 'Property_Humidity']
  ])
  const direct = (loc: HouseNode, name: string, value: string, type: string, rel: string) => {
    const p = attach(loc, [node(name, value, { type, relatesTo: rel })], 'points')
    properties.push(...p)
  }
  direct(living, 'T2', 'Point_Measurement', 'Number:Temperature', 'Property_Temperature')
  direct(living, 'Hum2', 'Point_Measurement', 'Number:Dimensionless', 'Property_Humidity')
  direct(garden, 'T_out', 'Point_Measurement', 'Number:Temperature', 'Property_Temperature')
  direct(garden, 'Hum_out', 'Point_Measurement', 'Number:Dimensionless', 'Property_Humidity')
  direct(living, 'Bat', 'Point_Status', 'Switch', 'Property_LowBattery')
  direct(living, 'Smoke', 'Point_Alarm', 'Switch', '')
  const model: HouseModel = { equipment, locations: [living, garden], properties }
  return model
}

const states = (map: Record<string, string>) => (name: string) => map[name]

describe('isActive', () => {
  it('reads each kind like the room badges do', () => {
    expect(isActive('lights', 'ON')).toBe(true)
    expect(isActive('lights', '40')).toBe(true)
    expect(isActive('lights', '0')).toBe(false)
    expect(isActive('lights', '120,50,0')).toBe(false)
    expect(isActive('lights', '120,50,30')).toBe(true)
    expect(isActive('windows', 'OPEN')).toBe(true)
    expect(isActive('windows', 'CLOSED')).toBe(false)
    expect(isActive('locks', 'UNLOCKED')).toBe(true)
  })

  it('ignores states that are not known yet', () => {
    expect(isActive('lights', undefined)).toBe(false)
    expect(isActive('lights', 'NULL')).toBe(false)
    expect(isActive('windows', 'UNDEF')).toBe(false)
  })
})

describe('units', () => {
  it('turns temperatures into Celsius', () => {
    expect(celsiusOf('21.3 °C')).toBe(21.3)
    expect(celsiusOf('70 °F')).toBeCloseTo(21.11, 1)
    expect(celsiusOf('294.15 K')).toBeCloseTo(21, 5)
    expect(celsiusOf('21,5')).toBe(21.5)
    expect(celsiusOf('5 W')).toBeNull()
    expect(celsiusOf('NULL')).toBeNull()
  })

  it('reads humidity as a percentage', () => {
    expect(percentOf('48 %')).toBe(48)
    expect(percentOf('48')).toBe(48)
    expect(percentOf('48 W')).toBeNull()
  })
})

describe('buildEntries and summarize', () => {
  const entries = buildEntries(house())
  const byKind = (kind: string) => entries.filter((e) => e.kind === kind)

  it('finds a kind only when the house has it', () => {
    expect(byKind('lights')).toHaveLength(2)
    expect(byKind('presence')).toHaveLength(0)
  })

  it('counts a light with a switch and a dimmer once', () => {
    const ceiling = byKind('lights').find((e) => e.label === 'Ceiling')
    expect(ceiling?.names).toEqual(['L1_switch', 'L1_dim'])
    const counted = summarize(entries, states({ L1_switch: 'ON', L1_dim: '50', L2: '0' }))
    expect(counted.active.lights.map((e) => e.label)).toEqual(['Ceiling'])
  })

  it('counts plugs on their power point, not their wattage', () => {
    expect(byKind('plugs')[0].names).toEqual(['P1_power'])
    expect(summarize(entries, states({ P1_power: 'ON', P1_watts: '120 W' })).active.plugs).toHaveLength(1)
    expect(summarize(entries, states({ P1_power: 'OFF', P1_watts: '120 W' })).active.plugs).toHaveLength(0)
  })

  it('counts openings, gate, garage doors and locks separately', () => {
    const s = summarize(entries, states({ W1: 'OPEN', D1: 'OPEN', K1: 'OPEN', G1: 'OPEN', GD1: 'CLOSED' }))
    expect([s.active.windows, s.active.doors, s.active.locks, s.active.gates, s.active.garagedoors].map((a) => a.length)).toEqual([
      1, 1, 1, 1, 0
    ])
  })

  it('counts airco, heating, low batteries and alarms', () => {
    const s = summarize(entries, states({ A1: 'ON', H1: 'ON', B1_heat: 'OFF', Bat: 'ON', Smoke: 'ON' }))
    expect(s.active.airco).toHaveLength(1)
    expect(s.active.heating.map((e) => e.label)).toEqual(['Radiator'])
    expect(s.active.battery).toHaveLength(1)
    expect(s.active.alarms).toHaveLength(1)
  })

  it('names the room of an entry and flags the outdoor ones', () => {
    const gate = byKind('gates')[0]
    expect(gate.room).toBe('Garden')
    expect(gate.outdoor).toBe(true)
    expect(byKind('windows')[0].room).toBe('Living room')
  })

  it('averages indoor temperature and humidity only, with units', () => {
    const s = summarize(
      entries,
      states({ T1: '21.0 °C', T2: '70 °F', T_out: '-3 °C', B1_temp: '60 °C', Hum1: '40 %', Hum2: '51 %', Hum_out: '95 %' })
    )
    expect(s.temperature).toBe(21.1)
    expect(s.humidity).toBe(46)
  })

  it('has no average without a reading', () => {
    const s = summarize(entries, states({ T1: 'NULL', T2: 'UNDEF', T_out: '9 °C' }))
    expect(s.temperature).toBeNull()
    expect(s.humidity).toBeNull()
  })
})

describe('cards of the Home page', () => {
  const entries = buildEntries(house())
  const kind = (k: string) => entries.filter((e) => e.kind === k)

  it('points equipment at its class card and other Items at their property card', () => {
    expect(kind('lights')[0]).toMatchObject({ cardTab: 'equipment', cardKey: 'Lightbulb' })
    expect(kind('windows')[0]).toMatchObject({ cardTab: 'equipment', cardKey: 'Window' })
    expect(kind('gates')[0]).toMatchObject({ cardTab: 'equipment', cardKey: 'Gate' })
    expect(kind('temperature')[0]).toMatchObject({ cardTab: 'properties', cardKey: 'Temperature' })
    expect(kind('battery')[0]).toMatchObject({ cardTab: 'properties', cardKey: 'LowBattery' })
  })

  it('has no card for an alarm that relates to no property', () => {
    expect(kind('alarms')[0]).toMatchObject({ cardTab: '', cardKey: '' })
    expect(bestCard(kind('alarms'))).toBeNull()
  })

  it('picks the card that holds most of the entries', () => {
    const doors = [
      { ...kind('doors')[0], cardKey: 'FrontDoor' },
      { ...kind('doors')[0], cardKey: 'InnerDoor' },
      { ...kind('doors')[0], cardKey: 'InnerDoor' }
    ]
    expect(bestCard(doors)).toEqual({ tab: 'equipment', key: 'InnerDoor' })
    expect(bestCard([])).toBeNull()
  })
})
