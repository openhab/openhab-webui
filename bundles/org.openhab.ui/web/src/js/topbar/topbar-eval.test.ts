import { describe, expect, it } from 'vitest'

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
  pickColor,
  readState
} from './topbar-eval'

describe('parseQuantity and readState', () => {
  it('reads a number and its unit', () => {
    expect(parseQuantity('21.3 °C')).toEqual({ value: 21.3, unit: '°C' })
    expect(parseQuantity('12,5 ms')).toEqual({ value: 12.5, unit: 'ms' })
    expect(parseQuantity('-4')).toEqual({ value: -4, unit: '' })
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
  it('rounds, replaces the unit and applies a template', () => {
    expect(formatReading(readState('12.567 ms'), { decimals: 0 })).toBe('13 ms')
    expect(formatReading(readState('12.567 ms'), { decimals: 2, unit: 's' })).toBe('12.57 s')
    expect(formatReading(readState('42 ms'), { format: '{value} {unit} ping' })).toBe('42 ms ping')
    expect(formatReading(readState('42'), { format: '{value}%' })).toBe('42%')
  })
  it('leaves text alone', () => {
    expect(formatReading(readState('Heating'))).toBe('Heating')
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
  it('adds the names listed by hand and leaves out repeats', () => {
    expect(extractItemNames('=items.A.state', ['B', ' A ', ''])).toEqual(['A', 'B'])
    expect(extractItemNames(undefined, 'X, Y')).toEqual(['X', 'Y'])
  })
})
