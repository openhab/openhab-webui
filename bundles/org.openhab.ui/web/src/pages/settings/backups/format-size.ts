const UNITS = ['B', 'kB', 'MB', 'GB', 'TB']

/**
 * Formats a file size using the largest unit that keeps the value at 1 or above.
 */
export function formatSize(bytes: number): string {
  let value = bytes
  let unit = 0
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000
    unit++
  }
  return `${unit > 0 && value < 10 ? value.toFixed(1) : Math.round(value)} ${UNITS[unit]}`
}
