import { describe, expect, it } from 'vitest'

import { isLightOn } from './badge-states'

describe('isLightOn', () => {
  it('reads a switch, a dimmer and a colour as on or off', () => {
    expect(['ON', '40', '1', '120,100,50', '120,100,0.5'].map(isLightOn)).toEqual([true, true, true, true, true])
    expect(['OFF', '0', 'NULL', 'UNDEF', '120,100,0'].map(isLightOn)).toEqual([false, false, false, false, false])
  })

  it('reads a lit colour lamp as on in every colour a lamp can report, and as off only without brightness', () => {
    const lit = ['0,0,100', '175.5285,100,100', '179.999,100,100', '240.000,3.759800,52.157', '0.000,100,100']
    expect(lit.filter(isLightOn)).toEqual(lit)
    expect(['179.999,100,0', '0,0,0'].filter(isLightOn)).toEqual([])
  })

  it('reads a colour whose brightness is written with decimals as off when it is zero', () => {
    expect(isLightOn('120,100,0.0')).toBe(false)
    expect(isLightOn('0,0,0.00')).toBe(false)
  })
})
