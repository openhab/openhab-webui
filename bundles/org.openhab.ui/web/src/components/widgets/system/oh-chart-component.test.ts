import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import dayjs from 'dayjs'

const mockState = vi.hoisted(() => ({
  config: undefined as any,
  slots: undefined as any,
  startTime: undefined as any,
  endTime: undefined as any,
  options: undefined as any,
  period: undefined as any
}))

const mockDispose = vi.fn()

vi.mock('vue-echarts', () => ({
  default: defineComponent({
    name: 'VChart',
    setup(_props, { expose }) {
      expose({
        dispose: mockDispose
      })
      return () => null
    }
  })
}))

vi.mock('framework7-vue', () => ({
  f7: {
    on: vi.fn(),
    off: vi.fn(),
    instance: {
      off: vi.fn()
    },
    calendar: {
      create: vi.fn()
    }
  },
  f7ready: (cb: () => void) => cb()
}))

vi.mock('@/js/stores/useUIOptionsStore', () => ({
  useUIOptionsStore: () => ({
    darkMode: 'light'
  })
}))

vi.mock('@/js/stores/useRuntimeStore', () => ({
  useRuntimeStore: () => ({
    locale: 'en-US'
  })
}))

vi.mock('@/components/widgets/useWidgetContext', () => ({
  useWidgetContext: () => ({
    config: mockState.config,
    slots: mockState.slots,
    evaluateExpression: (key: string, val: unknown) => val
  })
}))

vi.mock('@/components/widgets/useWidgetAction', () => ({
  useWidgetAction: () => ({
    performAction: vi.fn()
  })
}))

vi.mock('../chart/useChart', () => ({
  useChart: () => ({
    startTime: mockState.startTime,
    endTime: mockState.endTime,
    options: mockState.options,
    period: mockState.period,
    earlierPeriod: vi.fn(),
    laterPeriod: vi.fn(),
    setDate: vi.fn(),
    setPeriod: vi.fn()
  })
}))

import OhChartComponent from './oh-chart-component.vue'

describe('oh-chart-component.vue', () => {
  beforeEach(() => {
    mockState.config = ref({})
    mockState.slots = ref({})
    mockState.startTime = ref(null)
    mockState.endTime = ref(null)
    mockState.options = ref({})
    mockState.period = ref('D')
  })

  it('disposes the VChart instance when unmounted', async () => {
    mockDispose.mockClear()
    const wrapper = mount(OhChartComponent, {
      global: {
        stubs: {
          'f7-menu': true,
          'f7-menu-item': true,
          'f7-menu-dropdown': true,
          'f7-menu-dropdown-item': true
        }
      },
      props: {
        context: {
          component: {
            component: 'oh-chart',
            config: {}
          }
        } as any
      }
    })

    await nextTick()
    expect(wrapper.exists()).toBe(true)

    wrapper.unmount()
    expect(mockDispose).toHaveBeenCalledTimes(1)
  })

  it('disposes the VChart instance on forceRerender', async () => {
    mockDispose.mockClear()
    const wrapper = mount(OhChartComponent, {
      global: {
        stubs: {
          'f7-menu': true,
          'f7-menu-item': true,
          'f7-menu-dropdown': true,
          'f7-menu-dropdown-item': true
        }
      },
      props: {
        context: {
          component: {
            component: 'oh-chart',
            config: {}
          }
        } as any
      }
    })

    await nextTick()
    const vm = wrapper.vm as any
    vm.forceRerender()
    expect(mockDispose).toHaveBeenCalledTimes(1)
  })

  it('formats the fixed period label using the evaluated chartType expression', async () => {
    const startTime = dayjs('2026-12-01')
    mockState.config.value = { chartType: 'month' }
    mockState.startTime.value = startTime
    mockState.endTime.value = dayjs('2027-01-01')

    const wrapper = mount(OhChartComponent, {
      global: {
        stubs: {
          'f7-menu': {
            template: '<div><slot /></div>'
          },
          'f7-menu-item': {
            props: ['text'],
            template: '<div class="menu-item">{{ text }}</div>'
          },
          'f7-menu-dropdown': true,
          'f7-menu-dropdown-item': true
        }
      },
      props: {
        context: {
          component: {
            component: 'oh-chart',
            config: { chartType: "=vars.tab ? vars.tab : 'month'" }
          }
        } as any
      }
    })

    await nextTick()
    expect(wrapper.text()).toContain(startTime.format('MMM YYYY'))
    expect(wrapper.text()).not.toContain("=vars.tab ? vars.tab : 'month'")
  })
})
