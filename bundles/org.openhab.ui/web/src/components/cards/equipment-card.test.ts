import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { nextTick, reactive } from 'vue'

import EquipmentCard from './equipment-card.vue'
import { lamp } from './glance/glance-fixtures'

describe('equipment-card', () => {
  beforeEach(() => setActivePinia(createPinia()))

  const mountCard = (config = {}, slots = {}, tabContext = {}) => {
    const states = reactive<Record<string, { state: string }>>({ A_Light: { state: 'ON' }, B_Light: { state: 'OFF' } })
    const read = new Set<string>()
    const store = new Proxy(states, { get: (target, name: string) => (read.add(name), target[name]) })
    const card = mount(EquipmentCard, {
      props: {
        element: { key: 'Lightbulb', equipment: [lamp('A'), lamp('B')] },
        context: { component: { component: 'oh-equipment-card', config, slots }, store },
        tabContext
      },
      global: {
        mocks: { $t: (key: string, params: object) => `${key} ${JSON.stringify(params)}` },
        stubs: { ModelCard: { template: '<div><slot name="glance" /></div>' }, GenericWidgetComponent: true, 'f7-button': true }
      }
    })
    return { card, states, read }
  }

  it('says the state and follows it', async () => {
    const { card, states } = mountCard()
    expect(card.get('.state-line').text()).toBe('home.cards.state.on.some {"n":1,"total":2,"unknown":0}')
    states.A_Light = { state: 'OFF' }
    await nextTick()
    expect(card.get('.state-line').text()).toBe('home.cards.state.on.none {"n":0,"total":2,"unknown":0}')
    states.B_Light = { state: 'NULL' }
    await nextTick()
    expect(card.find('.state-line').exists()).toBe(false)
  })

  it.each([
    ['the card hides it', mountCard.bind(null, { disableState: true })],
    ['the tab hides it', mountCard.bind(null, {}, {}, { disableState: true })],
    ['the card has a glance slot', mountCard.bind(null, {}, { glance: [{ component: 'Label', config: {} }] })],
    ['the card has a header slot', mountCard.bind(null, {}, { header: [{ component: 'Label', config: {} }] })]
  ])('reads no state when %s', (_, mounted) => {
    const { card, read } = mounted()
    expect(card.find('.state-line').exists()).toBe(false)
    expect([...read]).toEqual([])
  })
})
