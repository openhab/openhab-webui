import { describe, expect, it } from 'vitest'

import { COLOR_NAMES, colorValue } from '@/js/topbar/topbar-eval'

import { chipParameters } from './topbar-chip'

describe('the help of the color rules', () => {
  it('names the colors that work and no others', () => {
    const help = chipParameters((id) => id).find((p) => p.name === 'colorRules')!.description as string
    const names = [
      ...help
        .split('Colors are ')[1]
        .split(' or a hex')[0]
        .matchAll(/<code>([a-z]+)<\/code>/g)
    ].map((m) => m[1])
    expect(names.filter((name) => colorValue(name) === undefined)).toEqual([])
    expect(names.toSorted()).toEqual(COLOR_NAMES.toSorted())
  })
})
