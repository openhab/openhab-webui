import { describe, it, expect } from 'vitest'
import { compareItems, compareRules } from '../widget-order'

const item = (name: string, semantics?: string, widgetOrder?: number | string, modelPath: any[] = []): any => ({
  name,
  label: name,
  modelPath,
  metadata: {
    ...(semantics ? { semantics: { value: semantics } } : {}),
    ...(widgetOrder !== undefined ? { widgetOrder: { value: String(widgetOrder) } } : {})
  }
})

describe('compareItems', () => {
  it('orders Location Items before other Items regardless of widgetOrder', () => {
    const location = item('Room', 'Location_Indoor_Room', 5)
    const point = item('Temp', 'Point_Measurement', 1)
    expect(compareItems(location, point)).toBeLessThan(0)
    expect(compareItems(point, location)).toBeGreaterThan(0)
  })

  it('is transitive for a mix of Location and non-Location Items', () => {
    const parentA = item('ParentA', 'Location_Indoor', 1)
    const parentB = item('ParentB', 'Location_Indoor', 2)
    // A and B are ordered by their parents, own widgetOrder A=3, B=1, non-Location C=2
    const a = item('A', 'Location_Indoor_Room', 3, [parentA])
    const b = item('B', 'Location_Indoor_Room', 1, [parentB])
    const c = item('C', 'Equipment', 2)
    const sorted = [c, b, a].sort(compareItems).map((i) => i.name)
    expect(sorted).toEqual(['A', 'B', 'C'])
    expect([a, b, c].sort(compareItems).map((i) => i.name)).toEqual(sorted)
    expect([b, a, c].sort(compareItems).map((i) => i.name)).toEqual(sorted)
  })

  it('still orders non-Location Items by widgetOrder, then label', () => {
    const items = [item('b'), item('a'), item('z', undefined, 2), item('y', undefined, 1)]
    expect(items.sort(compareItems).map((i) => i.name)).toEqual(['y', 'z', 'a', 'b'])
  })

  it.each(['', 'first'])('treats the non-numeric widgetOrder "%s" as not set', (value) => {
    const invalid = item('a', undefined, value)
    const ordered = item('z', undefined, 1)
    const unset = item('b')
    expect(compareItems(invalid, ordered)).toBeGreaterThan(0)
    expect(compareItems(ordered, invalid)).toBeLessThan(0)
    expect(compareItems(invalid, unset)).toBeLessThan(0)
    expect(compareItems(unset, invalid)).toBeGreaterThan(0)
  })

  it('compares the widgetOrder of parents numerically', () => {
    const roomX = item('RoomX', 'Location_Indoor_Room', undefined, [item('FloorX', 'Location_Indoor_Floor', 2)])
    const roomY = item('RoomY', 'Location_Indoor_Room', undefined, [item('FloorY', 'Location_Indoor_Floor', 10)])
    expect(compareItems(roomX, roomY)).toBeLessThan(0)
    expect(compareItems(roomY, roomX)).toBeGreaterThan(0)
  })
})

describe('compareRules', () => {
  const rule = (name?: string): any => ({ uid: name ?? 'unnamed', name })

  it('orders rules by name with unnamed rules last, regardless of the input order', () => {
    const [a, b, unnamed] = [rule('A'), rule('B'), rule()]
    for (const rules of [
      [b, unnamed, a],
      [unnamed, b, a],
      [a, b, unnamed]
    ]) {
      expect(rules.sort(compareRules).map((r) => r.uid)).toEqual(['A', 'B', 'unnamed'])
    }
  })

  it('treats two unnamed rules as equal', () => {
    expect(compareRules(rule(), rule())).toBe(0)
  })
})
