import { describe, expect, it } from 'vitest'
import { evaluate, parse } from 'jse-eval'

import {
  aggregate,
  colorValue,
  extractItemNames,
  formatReading,
  matches,
  parseColorRules,
  parseCondition,
  parseQuantity,
  parseValueMap,
  shortcutsToItems,
  pickColor,
  readState
} from './topbar-eval'

describe('parseQuantity and readState', () => {
  it('reads a number and its unit', () => {
    expect(parseQuantity('21.3 °C')).toEqual({ value: 21.3, unit: '°C' })
    expect(parseQuantity('12,5 ms')).toEqual({ value: 12.5, unit: 'ms' })
    expect(parseQuantity('-4')).toEqual({ value: -4, unit: '' })
    expect(parseQuantity('50%')).toEqual({ value: 50, unit: '%' })
    expect(parseQuantity('5 m/s')).toEqual({ value: 5, unit: 'm/s' })
    expect(parseQuantity('1.5E3 W')).toEqual({ value: 1500, unit: 'W' })
  })
  it('takes a state that only starts with a number as text', () => {
    const texts = ['2026-12-25T10:00:00.000+0100', '12:30', '120,100,50', '52.3,4.9,10', '5.3.0', '192.168.1.10', '3 of 5']
    for (const text of texts) {
      expect(parseQuantity(text)).toBeNull()
      expect(readState(text)).toMatchObject({ text, number: null, unit: '' })
    }
  })
  it('gives nothing for text and unknown states', () => {
    expect(parseQuantity('ONLINE')).toBeNull()
    expect(parseQuantity('NULL')).toBeNull()
    expect(parseQuantity(undefined)).toBeNull()
    expect(readState('UNDEF').number).toBeNull()
  })
})

describe('conditions', () => {
  const at = (state: string) => readState(state)
  it('compares numbers', () => {
    expect(matches(parseCondition('> 100')!, at('150 ms'))).toBe(true)
    expect(matches(parseCondition('>100')!, at('100 ms'))).toBe(false)
    expect(matches(parseCondition('>= 100')!, at('100 ms'))).toBe(true)
    expect(matches(parseCondition('< 20')!, at('19'))).toBe(true)
    expect(matches(parseCondition('<= 20')!, at('21'))).toBe(false)
    expect(matches(parseCondition('-5..5')!, at('-2'))).toBe(true)
    expect(matches(parseCondition('10..20')!, at('21'))).toBe(false)
  })
  it('does not compare text as a number', () => {
    expect(matches(parseCondition('> 1')!, at('ONLINE'))).toBe(false)
    expect(matches(parseCondition('> 100')!, at('2026-12-25T10:00:00.000+0100'))).toBe(false)
  })
  it('takes a threshold with a unit, without comparing the unit', () => {
    expect(matches(parseCondition('> 100 W')!, at('150 W'))).toBe(true)
    expect(matches(parseCondition('> 100 W')!, at('50 W'))).toBe(false)
    expect(matches(parseCondition('= 21 °C')!, at('21.0 °C'))).toBe(true)
  })
  it('reads == as equals', () => {
    expect(matches(parseCondition('== ON')!, at('ON'))).toBe(true)
    expect(matches(parseCondition('== ON')!, at('OFF'))).toBe(false)
    expect(matches(parseCondition('==5')!, at('5 W'))).toBe(true)
  })
  it('reads a range with decimal commas and with its bounds in either order', () => {
    expect(matches(parseCondition('10,5..20')!, at('10.7'))).toBe(true)
    expect(matches(parseCondition('10,5..20')!, at('10.2'))).toBe(false)
    expect(matches(parseCondition('20..10')!, at('15'))).toBe(true)
    expect(matches(parseCondition('20..10')!, at('25'))).toBe(false)
  })
  it('does not call a state that has not arrived different, but NULL and UNDEF are', () => {
    expect(matches(parseCondition('!= ONLINE')!, at('OFFLINE'))).toBe(true)
    expect(matches(parseCondition('!= ONLINE')!, readState(undefined))).toBe(false)
    expect(matches(parseCondition('!= ONLINE')!, at('-'))).toBe(false)
    expect(matches(parseCondition('!= ONLINE')!, at('NULL'))).toBe(true)
    expect(matches(parseCondition('!= ON')!, at('UNDEF'))).toBe(true)
  })
  it('matches text without regard to case, with a bare word meaning equals', () => {
    expect(matches(parseCondition('ONLINE')!, at('online'))).toBe(true)
    expect(matches(parseCondition('= ON')!, at('OFF'))).toBe(false)
    expect(matches(parseCondition('!= ON')!, at('OFF'))).toBe(true)
    expect(matches(parseCondition('contains door')!, at('Front Door open'))).toBe(true)
  })
  it('treats 0 and 0.0 as the same number', () => {
    expect(matches(parseCondition('= 0')!, at('0.0'))).toBe(true)
  })
  it('knows active and any', () => {
    expect(matches(parseCondition('active')!, at('ON'))).toBe(true)
    expect(matches(parseCondition('active')!, at('OPEN'))).toBe(true)
    expect(matches(parseCondition('active')!, at('30'))).toBe(true)
    expect(matches(parseCondition('active')!, at('0'))).toBe(false)
    expect(matches(parseCondition('active')!, at('NULL'))).toBe(false)
    expect(matches(parseCondition('*')!, at('anything'))).toBe(true)
  })
  it('has no condition for an empty text', () => {
    expect(parseCondition('  ')).toBeNull()
    expect(parseCondition(undefined)).toBeNull()
  })
})

describe('colours', () => {
  it('turns names and CSS colours into values and refuses the rest', () => {
    expect(colorValue('orange')).toBe('var(--f7-color-orange)')
    expect(colorValue(' Red ')).toBe('var(--f7-color-red)')
    expect(colorValue('#ff8800')).toBe('#ff8800')
    expect(colorValue('rgb(1, 2, 3)')).toBe('rgb(1, 2, 3)')
    expect(colorValue('red; background: url(x)')).toBeUndefined()
    expect(colorValue('notacolor')).toBeUndefined()
  })
  it('picks the first rule that matches and skips rules that do not parse', () => {
    const rules = parseColorRules(['> 200 : red', '> 100 : orange', 'broken', '>= 0 : green', '* : nonsense'])
    expect(rules).toHaveLength(3)
    expect(pickColor(rules, readState('250 ms'))).toBe('red')
    expect(pickColor(rules, readState('150 ms'))).toBe('orange')
    expect(pickColor(rules, readState('20 ms'))).toBe('green')
    expect(pickColor(rules, readState('ONLINE'))).toBeUndefined()
  })
  it('maps states to colours', () => {
    const rules = parseColorRules(['ONLINE : green', 'OFFLINE : red'])
    expect(pickColor(rules, readState('OFFLINE'))).toBe('red')
  })
})

describe('formatReading', () => {
  it('cuts a short number to two decimals, but never shows a value that is not 0 as 0', () => {
    const short = (n: number) => formatReading({ text: String(n), number: n, unit: 'kW' }, { short: true })
    expect([21.23333, 21, 0, 0.004, -0.0012345, 1234.5678].map(short)).toEqual([
      '21.23 kW',
      '21 kW',
      '0 kW',
      '0.004 kW',
      '-0.0012 kW',
      '1234.57 kW'
    ])
    expect(formatReading(readState('0.004 kW'), { short: true, decimals: 1 })).toBe('0.0 kW')
  })
  it('maps states to words first', () => {
    const map = parseValueMap(['ON=Online', 'off = Offline'])
    expect(formatReading(readState('ON'), { map })).toBe('Online')
    expect(formatReading(readState('OFF'), { map })).toBe('Offline')
    expect(formatReading(readState('NULL'), { map: parseValueMap(['NULL=?']) })).toBe('?')
  })
  it('shows a dash for an unknown state', () => {
    expect(formatReading(readState('UNDEF'))).toBe('–')
    expect(formatReading(readState(undefined))).toBe('–')
  })
  it('keeps the state as formatted by the server unless told otherwise', () => {
    expect(formatReading(readState('21.34 °C', '21 °C'))).toBe('21 °C')
    expect(formatReading(readState('21.34 °C', '21 °C'), { decimals: 1 })).toBe('21.3 °C')
  })
  it('rounds and replaces the unit', () => {
    expect(formatReading(readState('12.567 ms'), { decimals: 0 })).toBe('13 ms')
    expect(formatReading(readState('12.567 ms'), { decimals: 2, unit: 's' })).toBe('12.57 s')
  })
  it('leaves text alone', () => {
    expect(formatReading(readState('Heating'))).toBe('Heating')
    expect(formatReading(readState('5.3.0'))).toBe('5.3.0')
  })
  it('shows a text state as the server formats it', () => {
    expect(formatReading(readState('OPEN', 'Open'))).toBe('Open')
    expect(formatReading(readState('2026-12-25T10:00:00.000+0100', '25 Dec 10:00'), { decimals: 1 })).toBe('25 Dec 10:00')
    expect(formatReading(readState('OPEN', 'Open'), { map: parseValueMap(['OPEN=ajar']) })).toBe('ajar')
  })
  it('shows no unit for a blank one', () => {
    expect(formatReading(readState('12 ms'), { unit: ' ' })).toBe('12')
    expect(formatReading(readState('12 ms'), { unit: '' })).toBe('12')
  })
})

describe('aggregate', () => {
  const readings = ['ON', 'OFF', 'ON', 'NULL'].map((s) => readState(s))
  const numbers = ['10 W', '20 W', '30 W', 'UNDEF'].map((s) => readState(s))
  it('counts what is on by default and what matches a condition otherwise', () => {
    expect(aggregate('count', readings).number).toBe(2)
    expect(aggregate('count', readings, parseCondition('OFF')).number).toBe(1)
    expect(aggregate('count', numbers, parseCondition('> 15')).number).toBe(2)
  })
  it('combines the numbers and takes the unit of the first', () => {
    expect(aggregate('sum', numbers)).toEqual({ number: 60, unit: 'W' })
    expect(aggregate('avg', numbers)).toEqual({ number: 20, unit: 'W' })
    expect(aggregate('min', numbers).number).toBe(10)
    expect(aggregate('max', numbers).number).toBe(30)
    expect(aggregate('sum', numbers, parseCondition('> 15')).number).toBe(50)
  })
  it('takes the unit most members have and leaves out the others, whatever their order', () => {
    const mixed = ['1.2 kW', '500 W', '300 W'].map((s) => readState(s))
    expect(aggregate('sum', mixed)).toEqual({ number: 800, unit: 'W' })
    expect(aggregate('max', mixed)).toEqual({ number: 500, unit: 'W' })
    expect(aggregate('sum', [...mixed].reverse())).toEqual({ number: 800, unit: 'W' })
  })
  it('takes the unit of the first on a tie', () => {
    expect(
      aggregate(
        'sum',
        ['2 kW', '500 W', '1 kW', '300 W'].map((s) => readState(s))
      )
    ).toEqual({ number: 3, unit: 'kW' })
  })
  it('keeps the members without a unit', () => {
    expect(
      aggregate(
        'sum',
        ['500 W', '200', '300 W'].map((s) => readState(s))
      )
    ).toEqual({ number: 1000, unit: 'W' })
    expect(
      aggregate(
        'avg',
        ['10', '20'].map((s) => readState(s))
      )
    ).toEqual({ number: 15, unit: '' })
  })
  it('counts a color by its brightness, not by its hue', () => {
    const colors = ['120,100,0', '120,100,50'].map((s) => readState(s))
    expect(aggregate('count', colors).number).toBe(1)
  })
  it('has no number when no member has one', () => {
    expect(aggregate('avg', readings).number).toBeNull()
    expect(aggregate('count', []).number).toBe(0)
  })
})

describe('extractItemNames', () => {
  it('finds the Items an expression reads', () => {
    expect(extractItemNames('=items.Ping_ms.numericState > 100 ? items.Wan.state : ""')).toEqual(['Ping_ms', 'Wan'])
    expect(extractItemNames(`=items['My Item'].state + items["Other"].state`)).toEqual(['My Item', 'Other'])
    expect(extractItemNames(`=@'Wan_Down' + #'Wan_Up' + @@"Ping"`)).toEqual(['Wan_Down', 'Wan_Up', 'Ping'])
  })
  it('leaves out repeats', () => {
    expect(extractItemNames('=items.A.state + items.A.state')).toEqual(['A'])
    expect(extractItemNames(undefined)).toEqual([])
  })
})

describe('shortcutsToItems', () => {
  const items = {
    Temp: { state: '21.46 °C', displayState: '21.5 °C', numericState: 21.46 },
    Wan: { state: 'ON' }
  }
  const run = (text: string) => evaluate(parse(shortcutsToItems(text)), { items })

  it('reads the shortcuts on a literal name from items', () => {
    expect(run(`@'Temp'`)).toBe('21.5 °C')
    expect(run(`@"Wan"`)).toBe('ON')
    expect(run(`@@'Temp'`)).toBe('21.46 °C')
    expect(run(`#'Temp' > 20 ? 'warm' : 'cold'`)).toBe('warm')
    expect(run(`@@'Wan' + ' / ' + @'Temp'`)).toBe('ON / 21.5 °C')
    expect(run(`@@'Wan'+@'Temp'`)).toBe('ON21.5 °C')
    expect(run(`(#'Temp')`)).toBe(21.46)
  })
  it('is written without a lookbehind, which Safari before 16.4 cannot run', () => {
    expect(shortcutsToItems.toString()).not.toMatch(/\(\?<[!=]/)
  })
  it('leaves other text alone', () => {
    expect(shortcutsToItems(`items.Wan.state == 'ON' ? '#ff0000' : '#00ff00'`)).toBe(`items.Wan.state == 'ON' ? '#ff0000' : '#00ff00'`)
    expect(shortcutsToItems(`'#' + 'abc'`)).toBe(`'#' + 'abc'`)
    expect(shortcutsToItems(`@props.item`)).toBe(`@props.item`)
  })
})
