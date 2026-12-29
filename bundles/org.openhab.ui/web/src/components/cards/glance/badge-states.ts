/** Whether a light-like Item state means on: ON, a colour with brightness, or a dimmer above zero. */
export function isLightOn(state: string): boolean {
  const parts = state.split(',')
  return state === 'ON' || (parts.length === 3 && Number.parseFloat(parts[2]) > 0) || (state.indexOf(',') < 0 && Number.parseInt(state) > 0)
}

/** Whether a state means on or open, the default reading of a status badge. */
export function isOnOrOpen(state: string): boolean {
  return state === 'ON' || state === 'OPEN'
}
