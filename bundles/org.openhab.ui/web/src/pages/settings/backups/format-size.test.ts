import { describe, expect, it } from 'vitest'

import { formatSize } from './format-size'

describe('formatSize', () => {
  it.each([
    [0, '0 B'],
    [999, '999 B'],
    [1000, '1.0 kB'],
    [278887839, '279 MB'],
    [2500000000, '2.5 GB']
  ])('formats %i bytes as %s', (bytes, expected) => {
    expect(formatSize(bytes)).toBe(expected)
  })
})
