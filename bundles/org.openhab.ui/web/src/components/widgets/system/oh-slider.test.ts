import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sendCommand = vi.fn()

vi.mock('@/js/stores/useStatesStore', () => ({
  useStatesStore: () => ({ sendCommand })
}))

import ohSlider from './oh-slider.vue'
import slideMixin from './slide-mixin'

function createdWith(config: object, value: number) {
  const context = { config, value, sliderValue: null }
  ;(ohSlider as any).created.call(context)
  return context.sliderValue
}

describe('oh-slider.vue', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sendCommand.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('starts at the item state', () => {
    expect(createdWith({ min: 0, max: 100 }, 42)).toBe(42)
  })

  it('starts at the minimum while the item state is unknown', () => {
    expect(createdWith({ min: 0, max: 100 }, NaN)).toBe(0)
    expect(createdWith({ min: 10, max: 100 }, NaN)).toBe(10)
  })

  it('does not send the maximum when touched while the item state is unknown', () => {
    const config = { item: 'Slider', min: 0, max: 100 }
    const context: any = {
      config,
      value: NaN,
      sliderValue: createdWith(config, NaN),
      pendingCommand: null,
      commandInterval: 200,
      delayStateDisplay: 2000,
      context: { store: { Slider: { state: 'NULL', type: 'Percent' } } }
    }

    // same call as the touchend and click handlers
    ;(slideMixin as any).methods.sendCommandDebounced.call(context, context.sliderValue, true)
    vi.advanceTimersByTime(500)

    expect(sendCommand).toHaveBeenCalledExactlyOnceWith('Slider', '0')
  })
})
