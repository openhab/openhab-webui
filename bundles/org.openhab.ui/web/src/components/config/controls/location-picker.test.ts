import { describe, it, expect, vi } from 'vitest'
import { latLng } from 'leaflet'
import LocationPicker from './location-picker.vue'

function click(lat: number, lng: number): string {
  const emit = vi.fn()
  LocationPicker.methods.mapClicked.call({ $emit: emit }, { latlng: latLng(lat, lng) })
  const position = emit.mock.calls[0][1]
  return [position.lat, position.lng].join(',')
}

describe('location-picker', () => {
  it('emits longitudes within -180..180 when a repeated world copy is clicked', () => {
    expect(click(34.885931, 1202.34375)).toBe('34.885931,122.343750')
    expect(click(10, -190)).toBe('10.000000,170.000000')
  })

  it('keeps longitudes that are already valid, including the antimeridian', () => {
    expect(click(48, 6)).toBe('48.000000,6.000000')
    expect(click(0, 180)).toBe('0.000000,180.000000')
    expect(click(0, -180)).toBe('0.000000,-180.000000')
  })
})
