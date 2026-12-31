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

  describe('sending the last sent value again', () => {
    // resolves `value` from the mixin so the pending command and the item state interact as in the component
    function mixinContext(config: object, state: string) {
      const context: any = {
        config: { item: 'Slider', ...config },
        pendingCommand: null,
        commandInterval: 200,
        delayStateDisplay: 2000,
        context: { store: { Slider: { state, type: 'Number' } } }
      }
      const { itemState, value } = (slideMixin as any).computed
      Object.defineProperty(context, 'itemState', { get: itemState })
      Object.defineProperty(context, 'value', { get: value })
      return context
    }

    const send = (context: any, value: number, stop = false) => (slideMixin as any).methods.sendCommandDebounced.call(context, value, stop)

    // same calls as a drag followed by the touchend and click handlers
    function dragTo(context: any, value: number, holdFor = 0) {
      send(context, value)
      vi.advanceTimersByTime(holdFor)
      send(context, context.value, true)
      send(context, context.value, true)
    }

    it.each([
      ['released at once', {}, 0],
      ['released after the command was sent', {}, 500],
      ['with releaseOnly', { releaseOnly: true }, 500]
    ])('sends it once when the item state has changed in between, %s', (_, config, holdFor) => {
      const context = mixinContext(config, '70')

      dragTo(context, 80, holdFor)
      vi.advanceTimersByTime(5000)
      expect(sendCommand.mock.calls).toEqual([['Slider', '80']])

      // the item is still at 70, as if a rule had set it back
      dragTo(context, 80, holdFor)
      vi.advanceTimersByTime(5000)
      expect(sendCommand.mock.calls).toEqual([
        ['Slider', '80'],
        ['Slider', '80']
      ])
    })
  })
})
