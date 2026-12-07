import { f7 } from 'framework7-vue'
import { clean as cleanDiacritics } from 'diacritic'

export function normalizeLabel(label: string) {
  return cleanDiacritics(label.normalize('NFKD'))
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^0-9a-z_]/gi, '')
    .replace(/^([0-9])/, '_$1')
}
export function normalizeLabelForThingId(label: string) {
  return cleanDiacritics(label.normalize('NFKD'))
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^0-9a-z_-]/gi, '')
    .replace(/^-+/, '')
}
// Intl.Segmenter is stateless, so one instance is shared by all calls.
// It is missing in some supported browsers (e.g. Firefox < 125), so it is only created when available.
const graphemeSegmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null
/**
 * Returns the first user-perceived character of a label, so that e.g. an emoji is not split into surrogate halves
 * and keeps its variation selector.
 * Without Intl.Segmenter, the first code point is returned instead: an emoji still stays whole,
 * but a variation selector following it is dropped.
 *
 * @param label the label
 * @returns the first grapheme of the label, or an empty string if the label is empty
 */
export function firstGrapheme(label: string): string {
  if (!label) return ''
  if (graphemeSegmenter) {
    return graphemeSegmenter.segment(label).containing(0)?.segment ?? ''
  }
  return Array.from(label)[0] ?? ''
}
export function normalizeInput(id: any) {
  const inputElement: HTMLInputElement = document.querySelector(id) as HTMLInputElement
  inputElement.value = normalizeLabel(inputElement.value.trim())
  inputElement.dispatchEvent(new Event('input'))
}
export function normalizeInputForThingId(id: any) {
  const inputElement: HTMLInputElement = document.querySelector(id) as HTMLInputElement
  inputElement.value = normalizeLabelForThingId(inputElement.value.trim())
  inputElement.dispatchEvent(new Event('input'))
}
/**
 * Convert a color from HSB to RGB.
 *
 * @param h hue value (0-360)
 * @param s saturation value (0-1)
 * @param b brightness value (0-1)
 * @returns `[r, g, b]` array
 */
export function hsbToRgb(h: number, s: number, b: number) {
  const hsl = f7.utils.colorHsbToHsl(h, s, b)
  return f7.utils.colorHslToRgb(hsl[0], hsl[1], hsl[2])
}

/**
 * Converts a configured color into a CSS color string:
 * - `#rgb`/`#rrggbb` values are returned as-is
 * - openHAB HSB (three comma-separated numbers `h,s,b`) is converted to `rgb(r,g,b)`
 * - any other value is assumed to already be a valid CSS color (named, `rgb()`, `rgba()`,
 *   `hsl()`, `transparent`, `none`, …) and is passed through unchanged
 *
 * @param color color to convert
 * @returns {string|undefined} a CSS color string, or undefined when no color is given
 */
export function toRGBStyle(color: string | null | undefined): string | null {
  if (!color) return null
  const trimmed = color.trim()
  if (trimmed.startsWith('#')) return trimmed
  const parts = trimmed.split(',').map((p) => Number(p.trim()))
  if (parts.length === 3 && parts.every((p) => !isNaN(p))) {
    const rgb = hsbToRgb(parts[0], parts[1] / 100, parts[2] / 100)
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
  }
  return trimmed
}

/**
 * A simple hash function based on Java's `String::hashCode()` algorithm.
 *
 * Please note:
 * - This is not a cryptographically secure hash function.
 * - This is sensitive to the order of keys in an object.
 *
 * @param obj
 * @returns a 32-bit hash of the object
 */
export function simpleHash(obj: object | string): string {
  const str = JSON.stringify(obj)
  let hash = 0
  if (str.length === 0) return hash.toString()
  for (let i = 0; i < str.length; i++) {
    const chr = str.charCodeAt(i)
    hash = (hash << 5) - hash + chr
    hash |= 0 // Convert to 32bit integer
  }
  return (hash >>> 0).toString(36)
}

export function plural(text: string, count: number): string {
  return text + (count === 1 ? '' : 's')
}

export default {
  normalizeLabel,
  normalizeLabelForThingId,
  normalizeInput,
  normalizeInputForThingId,
  hsbToRgb,
  toRGBStyle,
  simpleHash,
  plural
}
