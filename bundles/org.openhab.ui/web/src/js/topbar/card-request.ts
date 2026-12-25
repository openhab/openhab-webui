import { reactive } from 'vue'

// set by the top bar, read by the Home model tab to open a card; kept apart so Home does not load the bar's code
export const cardRequest = reactive<{ tab: string; key: string; n: number }>({ tab: '', key: '', n: 0 })
