import { describe, expect, it } from 'vitest'

import { bestCard, buildEntries, isActive, summarize, type HouseKind, type HouseModel, type HouseNode } from './house-status'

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
  const direct = (loc: HouseNode, name: string, value: string, type: string, rel: string) => {
    const p = attach(loc, [node(name, value, { type, relatesTo: rel })], 'points')
    properties.push(...p)
  }
  direct(living, 'Bat', 'Point_Status', 'Switch', 'Property_LowBattery')
  direct(living, 'Smoke', 'Point_Alarm', 'Switch', '')
  const model: HouseModel = { equipment, locations: [living, garden], properties }
  return model
}

const states = (map: Record<string, string>) => (name: string) => map[name]

describe('isActive', () => {
  it('reads the states of each kind', () => {
    expect(isActive('lights', 'ON')).toBe(true)
    expect(isActive('lights', '40')).toBe(true)
    expect(isActive('lights', '0')).toBe(false)
    expect(isActive('lights', '120,50,0')).toBe(false)
    expect(isActive('lights', '120,50,30')).toBe(true)
    expect(isActive('windows', 'OPEN')).toBe(true)
    expect(isActive('windows', 'CLOSED')).toBe(false)
    expect(isActive('locks', 'UNLOCKED')).toBe(true)
    expect(isActive('locks', 'OPEN')).toBe(true)
    expect(isActive('locks', 'LOCKED')).toBe(false)
    expect(isActive('battery', 'ON')).toBe(true)
    expect(isActive('battery', '1')).toBe(true)
    expect(isActive('battery', '0')).toBe(false)
    expect(isActive('battery', 'OFF')).toBe(false)
  })

  it('does not take ON for unlocked, as it is locked for many locks', () => {
    expect(isActive('locks', 'ON')).toBe(false)
    expect(isActive('locks', 'OFF')).toBe(false)
  })

  it('ignores states that are not known yet', () => {
    expect(isActive('lights', undefined)).toBe(false)
    expect(isActive('lights', 'NULL')).toBe(false)
    expect(isActive('windows', 'UNDEF')).toBe(false)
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

  it('never counts the lock of a door as the door, and a lock with only a switch not at all', () => {
    const model = room((_living, equip) => {
      const door = equip('Door', 'Equipment_Door')
      point(door, 'D_contact', 'Point_Status', 'Contact', 'Property_Opening_OpenState')
      // the lock is part of the door, and its switch relates to the open state
      point(equip('Lock', 'Equipment_Lock', 'Group', door), 'K_lock', 'Point_Control', 'Switch', 'Property_Opening_OpenState')
      const side = equip('Side', 'Equipment_Door_SideDoor')
      point(side, 'S_contact', 'Point_Status', 'Contact', 'Property_Opening')
      point(side, 'S_bolt', 'Point_Status', 'Switch', 'Property_Opening_LockState')
      // a door with nothing but its lock decides nothing as a door
      point(equip('Shed', 'Equipment_Door'), 'Shed_bolt', 'Point_Status', 'Switch', 'Property_Opening_LockState')
    })
    expect(namesOf(model, 'doors')).toEqual([['D_contact'], ['S_contact']])
    expect(namesOf(model, 'locks')).toEqual([])
    for (const lock of ['ON', 'OFF']) {
      const s = summarize(
        buildEntries(model),
        states({ D_contact: 'CLOSED', K_lock: lock, S_contact: 'CLOSED', S_bolt: lock, Shed_bolt: lock })
      )
      expect(s.active.doors).toHaveLength(0)
      expect(s.active.locks).toHaveLength(0)
    }
  })

  it('counts the door sensor of a lock as a door, never as the lock', () => {
    const model = room((_living, equip) => {
      const door = equip('Door', 'Equipment_Door')
      const lock = equip('Lock', 'Equipment_Lock', 'Group', door)
      point(lock, 'K_lock', 'Point_Control', 'Switch', 'Property_Opening_OpenState')
      point(lock, 'K_sensor', 'Point_Status', 'Contact', 'Property_Opening_OpenState')
      // a smart lock that is no part of a door, with a contact of its bolt
      const smart = equip('Smart', 'Equipment_Lock')
      point(smart, 'S_bolt', 'Point_Status', 'Contact', 'Property_Opening_LockState')
      point(smart, 'S_sensor', 'Point_Status_OpenState', 'Contact')
    })
    expect(namesOf(model, 'doors')).toEqual([['K_sensor'], ['S_sensor']])
    expect(namesOf(model, 'locks')).toEqual([['S_bolt']])
    const entries = buildEntries(model)
    const open = summarize(entries, states({ K_lock: 'OFF', K_sensor: 'OPEN', S_bolt: 'CLOSED', S_sensor: 'OPEN' }))
    expect(open.active.doors.map((e) => e.names)).toEqual([['K_sensor'], ['S_sensor']])
    expect(open.active.locks).toHaveLength(0)
    const unlocked = summarize(entries, states({ K_lock: 'ON', K_sensor: 'CLOSED', S_bolt: 'OPEN', S_sensor: 'CLOSED' }))
    expect(unlocked.active.doors).toHaveLength(0)
    expect(unlocked.active.locks.map((e) => e.names)).toEqual([['S_bolt']])
  })

  it.each(['Property_Opening_LockState', 'Property_Opening', undefined])('reads the text state of a lock relating to %s', (relatesTo) => {
    const model = room((_living, equip) => {
      const lock = equip('Lock', 'Equipment_Lock')
      point(lock, 'K_user', 'Point_Status', 'String', relatesTo ? 'Property_Info' : undefined)
      point(lock, 'K_state', 'Point_Status', 'String', relatesTo)
    })
    const locks = (state: string) => summarize(buildEntries(model), states({ K_user: 'ON', K_state: state })).active.locks.length
    expect(['UNLOCKED', 'OPEN', 'LOCKED', 'ON', 'NULL'].map(locks)).toEqual([1, 1, 0, 0, 0])
  })

  it.each([
    ['Contact', 'Property_Opening_LockState', 'OPEN', 'CLOSED'],
    ['Contact', 'Property_Opening', 'OPEN', 'CLOSED'],
    ['String', 'Property_Opening_LockState', 'UNLOCKED', 'LOCKED'],
    ['String', 'Property_Opening', 'UNLOCKED', 'LOCKED']
  ])('lets a %s relating to %s decide for a lock that has a switch as well', (type, relatesTo, unlocked, locked) => {
    const model = room((_living, equip) => {
      const lock = equip('Lock', 'Equipment_Lock')
      point(lock, 'K_switch', 'Point_Control_Switch', 'Switch', 'Property_Opening_LockState')
      point(lock, 'K_state', 'Point_Status', type, relatesTo)
    })
    expect(namesOf(model, 'locks')).toEqual([['K_state']])
    const locks = (map: Record<string, string>) => summarize(buildEntries(model), states(map)).active.locks.length
    expect(locks({ K_switch: 'ON', K_state: locked })).toBe(0)
    expect(locks({ K_switch: 'OFF', K_state: unlocked })).toBe(1)
  })

  it('takes the contact without a tag for the lock, not the switch or the text before it', () => {
    const model = room((_living, equip) => {
      const lock = equip('Lock', 'Equipment_Lock')
      point(lock, 'K_switch', 'Point_Control_Switch', 'Switch')
      point(lock, 'K_user', 'Point_Status', 'String')
      point(lock, 'K_bolt', 'Point_Status', 'Contact')
    })
    expect(namesOf(model, 'locks')).toEqual([['K_bolt']])
  })

  it('takes neither a contact without a tag nor a text of the open state for a lock that has a switch', () => {
    const model = room((_living, equip) => {
      const lock = equip('Lock', 'Equipment_Lock')
      point(lock, 'K_switch', 'Point_Control_Switch', 'Switch', 'Property_Opening_LockState')
      point(lock, 'K_contact', 'Point_Status', 'Contact')
      point(lock, 'K_text', 'Point_Status', 'String', 'Property_Opening_OpenState')
    })
    expect(namesOf(model, 'locks')).toEqual([])
  })

  it('counts no lock that is a switch itself, or a group of switches', () => {
    const model = room((_living, equip) => {
      equip('Bolt', 'Equipment_Lock', 'Switch')
      equip('Bolts', 'Equipment_Lock')
      point(equip('Latch', 'Equipment_Lock'), 'Latch_switch', 'Point_Control_Switch', 'Switch')
    })
    // the Group may be one of contacts, only its state tells
    expect(namesOf(model, 'locks')).toEqual([['Bolts']])
    const locks = (state: string) => summarize(buildEntries(model), () => state).active.locks.map((e) => e.label)
    expect(locks('ON')).toEqual([])
    expect(locks('OPEN')).toEqual(['Bolts'])
  })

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
    ['locks', 'Equipment_Lock', 'Contact', 'Property_Opening_LockState', 'OPEN'],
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

  it('leaves out a card that Home does not show', () => {
    const doors = [
      { ...kind('doors')[0], cardKey: 'FrontDoor' },
      { ...kind('doors')[0], cardKey: 'InnerDoor' },
      { ...kind('doors')[0], cardKey: 'InnerDoor' }
    ]
    expect(bestCard(doors, (card) => card.key !== 'InnerDoor')).toEqual({ tab: 'equipment', key: 'FrontDoor' })
    expect(bestCard(doors, () => false)).toBeNull()
  })
})
