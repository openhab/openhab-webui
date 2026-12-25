import { describe, expect, it } from 'vitest'

import {
  bestCard,
  buildEntries,
  isActive,
  percentOf,
  summarize,
  temperatureOf,
  type HouseKind,
  type HouseModel,
  type HouseNode
} from './house-status'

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
    expect(temperatureOf('21.3 °C')).toBe(21.3)
    expect(temperatureOf('70 °F')).toBeCloseTo(21.11, 1)
    expect(temperatureOf('294.15 K')).toBeCloseTo(21, 5)
    expect(temperatureOf('21,5')).toBe(21.5)
    expect(temperatureOf('5 W')).toBeNull()
    expect(temperatureOf('NULL')).toBeNull()
  })

  it('turns temperatures into Fahrenheit for a site that uses it', () => {
    expect(temperatureOf('70 °F', '°F')).toBe(70)
    expect(temperatureOf('21 °C', '°F')).toBeCloseTo(69.8, 5)
    expect(temperatureOf('294.15 K', '°F')).toBeCloseTo(69.8, 5)
    expect(temperatureOf('70', '°F')).toBe(70)
    expect(temperatureOf('5 W', '°F')).toBeNull()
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

  it('finds the lights of the house', () => {
    expect(byKind('lights')).toHaveLength(2)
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

  it('averages the temperature in the unit of the site', () => {
    const fahrenheit = summarize(entries, states({ T1: '21.0 °C', T2: '70 °F' }), '°F')
    expect(fahrenheit.temperature).toBe(69.9)
    expect(summarize(entries, states({ T1: '68', T2: '70 °F' }), '°F').temperature).toBe(69)
    expect(summarize(entries, states({ T1: '20', T2: '71.6 °F' })).temperature).toBe(21)
  })

  it('has no average without a reading', () => {
    const s = summarize(entries, states({ T1: 'NULL', T2: 'UNDEF', T_out: '9 °C' }))
    expect(s.temperature).toBeNull()
    expect(s.humidity).toBeNull()
  })
})

describe('what decides an entry', () => {
  /** A room with the equipment and the direct points a case needs. */
  type Equip = (label: string, value: string, type?: string, parent?: HouseNode) => HouseNode
  function room(build: (living: HouseNode, equip: Equip) => void): HouseModel {
    const living = node('Living', 'Location_Indoor_Room_LivingRoom', { type: 'Group' })
    const equipment: HouseNode[] = []
    build(living, (label, value, type = 'Group', parent = living) => {
      const e = attach(parent, [node(label, value, { type })], 'equipment')[0]
      equipment.push(e)
      return e
    })
    const points = (n: HouseNode): HouseNode[] => [...(n.points ?? []), ...(n.equipment ?? []).flatMap(points)]
    return { equipment, locations: [living], properties: points(living).filter((p) => p.metadata?.semantics?.config?.relatesTo) }
  }
  const point = (parent: HouseNode, name: string, value: string, type: string, relatesTo?: string) =>
    attach(parent, [node(name, value, { type, relatesTo })], 'points')[0]
  const namesOf = (model: HouseModel, kind: string) =>
    buildEntries(model)
      .filter((e) => e.kind === kind)
      .map((e) => e.names)

  it('does not let a point of another property decide', () => {
    const model = room((_living, equip) => {
      point(equip('Radiator', 'Equipment_HVAC_RadiatorControl'), 'R_bat', 'Point_Status', 'Switch', 'Property_LowBattery')
      point(equip('Window', 'Equipment_Window'), 'W_tamper', 'Point_Status', 'Contact', 'Property_Tampered')
    })
    expect(namesOf(model, 'heating')).toEqual([['Radiator']])
    expect(namesOf(model, 'windows')).toEqual([['Window']])
    const s = summarize(buildEntries(model), states({ R_bat: 'ON', W_tamper: 'OPEN' }))
    expect(s.active.heating).toHaveLength(0)
    expect(s.active.windows).toHaveLength(0)
    expect(s.active.battery).toHaveLength(1)
  })

  it.each([
    ['windows', 'Equipment_Window', 'Contact', 'Property_Opening_OpenState', 'OPEN'],
    ['windows', 'Equipment_Window', 'Contact', 'Property_Tilt', 'OPEN'],
    ['doors', 'Equipment_Door_FrontDoor', 'Contact', 'Property_Opening', 'OPEN'],
    ['garagedoors', 'Equipment_Door_GarageDoor', 'Switch', 'Property_Opening', 'ON'],
    ['gates', 'Equipment_Door_Gate', 'Contact', 'Property_Opening_OpenState', 'OPEN'],
    ['locks', 'Equipment_Lock', 'Switch', 'Property_Opening_LockState', 'ON'],
    ['plugs', 'Equipment_PowerOutlet', 'Switch', 'Property_Power', 'ON'],
    ['plugs', 'Equipment_PowerOutlet', 'Switch', 'Property_Enabled', 'ON'],
    ['plugs', 'Equipment_PowerOutlet', 'Switch', 'Property_Light', 'ON'],
    ['airco', 'Equipment_HVAC_AirConditioner', 'Switch', 'Property_Power', 'ON'],
    ['airco', 'Equipment_HVAC_AirConditioner', 'Switch', 'Property_Airconditioning', 'ON'],
    ['airco', 'Equipment_HVAC_AirConditioner', 'Switch', 'Property_Enabled', 'ON'],
    ['airco', 'Equipment_HVAC_AirConditioner', 'Switch', 'Property_Mode', 'ON'],
    ['heating', 'Equipment_HVAC_Thermostat', 'Switch', 'Property_Heating', 'ON'],
    ['heating', 'Equipment_HVAC_RadiatorControl', 'Switch', 'Property_Power', 'ON'],
    ['heating', 'Equipment_HVAC_RadiatorControl', 'Switch', 'Property_Enabled', 'ON'],
    ['heating', 'Equipment_HVAC_Thermostat', 'Switch', 'Property_Mode', 'ON']
  ])('lets a %s point of %s relating to %s decide', (kind, value, type, relatesTo, on) => {
    const model = room((_living, equip) => {
      const e = equip('E', value)
      point(e, 'E_bat', 'Point_Status', 'Switch', 'Property_LowBattery')
      point(e, 'E_own', 'Point_Control', type, relatesTo)
    })
    expect(namesOf(model, kind)).toEqual([['E_own']])
    expect(summarize(buildEntries(model), states({ E_own: on })).active[kind as HouseKind]).toHaveLength(1)
    expect(summarize(buildEntries(model), states({ E_own: type === 'Contact' ? 'CLOSED' : 'OFF' })).active[kind as HouseKind]).toHaveLength(
      0
    )
  })

  it('prefers a point of the power over one of the mode or the enabled state', () => {
    const model = room((_living, equip) => {
      const airco = equip('Airco', 'Equipment_HVAC_AirConditioner')
      point(airco, 'Airco_mode', 'Point_Control', 'Switch', 'Property_Mode')
      point(airco, 'Airco_power', 'Point_Control_Switch', 'Switch', 'Property_Power')
    })
    expect(namesOf(model, 'airco')).toEqual([['Airco_power']])
  })

  it('takes a point that relates to no property when none relates to the wanted one', () => {
    const model = room((_living, equip) => {
      const window = equip('Window', 'Equipment_Window')
      point(window, 'W_bat', 'Point_Status', 'Switch', 'Property_LowBattery')
      point(window, 'W_contact', 'Point_Status', 'Contact')
    })
    expect(namesOf(model, 'windows')).toEqual([['W_contact']])
    expect(summarize(buildEntries(model), states({ W_contact: 'OPEN' })).active.windows).toHaveLength(1)
  })

  it('takes the equipment itself when it has no points, if its type can tell', () => {
    const model = room((_living, equip) => {
      equip('Window', 'Equipment_Window')
      equip('Plug', 'Equipment_PowerOutlet', 'Switch')
      equip('Meter', 'Equipment_PowerOutlet', 'Number')
      equip('Lamp', 'Equipment_LightSource', 'Dimmer')
    })
    expect(namesOf(model, 'windows')).toEqual([['Window']])
    expect(namesOf(model, 'plugs')).toEqual([['Plug']])
    expect(namesOf(model, 'lights')).toEqual([['Lamp']])
    const s = summarize(buildEntries(model), states({ Window: 'OPEN', Plug: 'ON', Lamp: '0' }))
    expect([s.active.windows, s.active.plugs, s.active.lights].map((a) => a.length)).toEqual([1, 1, 0])
  })

  it('takes the switch of a light whose points relate to no light property', () => {
    const model = room((_living, equip) => {
      const lamp = equip('Lamp', 'Equipment_LightSource_Lightbulb')
      point(lamp, 'Lamp_level', 'Point_Control', 'Dimmer')
      point(lamp, 'Lamp_switch', 'Point_Control_Switch', 'Switch')
    })
    expect(namesOf(model, 'lights')).toEqual([['Lamp_switch']])
  })

  it('counts two light points on a room as two lights', () => {
    const model = room((living) => {
      point(living, 'Spots', 'Point_Control_Switch', 'Switch', 'Property_Light')
      point(living, 'Strip', 'Point_Control', 'Dimmer', 'Property_Brightness')
      point(living, 'Lux', 'Point_Measurement', 'Number', 'Property_Light')
    })
    expect(namesOf(model, 'lights')).toEqual([['Spots'], ['Strip']])
    expect(buildEntries(model).find((e) => e.id === 'lights:Spots')).toMatchObject({
      room: 'Living',
      cardTab: 'properties',
      cardKey: 'Light'
    })
  })

  it('counts two light points of other equipment as one light, named after the equipment', () => {
    const model = room((_living, equip) => {
      const fan = equip('Fan', 'Equipment_HVAC_Fan_CeilingFan')
      point(fan, 'Fan_light', 'Point_Control_Switch', 'Switch', 'Property_Light')
      point(fan, 'Fan_dim', 'Point_Control', 'Dimmer', 'Property_Brightness')
      point(fan, 'Fan_speed', 'Point_Control', 'Dimmer', 'Property_Speed')
    })
    const lights = buildEntries(model).filter((e) => e.kind === 'lights')
    expect(lights).toHaveLength(1)
    expect(lights[0]).toMatchObject({ label: 'Fan', names: ['Fan_light', 'Fan_dim'] })
  })

  it('counts a light inside a light, and a door inside a door, once', () => {
    const model = room((_living, equip) => {
      const chandelier = equip('Chandelier', 'Equipment_LightSource')
      const bulb = equip('Bulb', 'Equipment_LightSource_Lightbulb', 'Group', chandelier)
      point(bulb, 'Bulb_switch', 'Point_Control_Switch', 'Switch', 'Property_Light')
      const door = equip('Door', 'Equipment_Door')
      const leaf = equip('Leaf', 'Equipment_Door', 'Group', door)
      point(leaf, 'Leaf_contact', 'Point_Status', 'Contact', 'Property_Opening')
    })
    const entries = buildEntries(model)
    expect(entries.filter((e) => e.kind === 'lights').map((e) => [e.label, e.names])).toEqual([['Chandelier', ['Bulb_switch']]])
    expect(entries.filter((e) => e.kind === 'doors').map((e) => [e.label, e.names])).toEqual([['Door', ['Leaf_contact']]])
  })

  it('counts a heating point on a room, but not one its equipment already counts', () => {
    const model = room((living, equip) => {
      point(living, 'Floor_heat', 'Point_Control', 'Switch', 'Property_Heating')
      point(equip('Boiler', 'Equipment_HVAC_Boiler'), 'Boiler_heat', 'Point_Control', 'Switch', 'Property_Heating')
    })
    expect(namesOf(model, 'heating')).toEqual([['Boiler_heat'], ['Floor_heat']])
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
