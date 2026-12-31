import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'

import { useStatesStore } from '@/js/stores/useStatesStore'
import type { WidgetContext } from './types'
import { useWidgetExpression, type EvaluateExpressionFn } from './useWidgetExpression'

// The theme options require an initialised Framework7 app
vi.mock('@/js/stores/useUIOptionsStore', () => ({ useUIOptionsStore: () => ({ themeOptions: () => ({}) }) }))

const POWER_STATE = '31.822000000000006 W'

function setupEvaluateExpression(): EvaluateExpressionFn {
  let evaluateExpression: EvaluateExpressionFn
  mount({
    setup() {
      evaluateExpression = useWidgetExpression().evaluateExpression
      return () => null
    }
  })
  return evaluateExpression!
}

describe('useWidgetExpression Item state operators', () => {
  let evaluateExpression: EvaluateExpressionFn
  let context: WidgetContext

  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    evaluateExpression = setupEvaluateExpression()
    context = {
      store: useStatesStore().trackedItems,
      loop: { listItem: { name: 'Power', state: POWER_STATE } }
    } as unknown as WidgetContext
    return () => vi.useRealTimers()
  })

  it('returns the state of a valid Item', () => {
    useStatesStore().setItemState('Power', { state: POWER_STATE, displayState: '32 W', numericState: 31.822, type: 'Quantity' })

    expect(evaluateExpression('display', '=@loop.listItem.name', context)).toBe('32 W')
    expect(evaluateExpression('raw', '=@@loop.listItem.name', context)).toBe(POWER_STATE)
    expect(evaluateExpression('numeric', '=#loop.listItem.name > 1', context)).toBe(true)
    vi.advanceTimersByTime(500)
    expect(useStatesStore().isItemTracked('Power')).toBe(true)
  })

  // see https://github.com/openhab/openhab-webui/issues/4516
  it('does not track an Item state used as Item name', () => {
    expect(evaluateExpression('display', '=@loop.listItem.state', context)).toBe('-')
    expect(evaluateExpression('raw', '=@@loop.listItem.state', context)).toBe('-')
    expect(evaluateExpression('numeric', '=#loop.listItem.state > 1', context)).toBe(false)
    expect(evaluateExpression('items', '=items[loop.listItem.state].state', context)).toBe('-')
    vi.advanceTimersByTime(500)
    expect(useStatesStore().isItemTracked(POWER_STATE)).toBe(false)
  })
})
