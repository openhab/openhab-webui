import { describe, expect, it } from 'vitest'

import { chatMessageHtml } from './chat-message-html'

describe('chatMessageHtml', () => {
  it('keeps formatting', () => {
    expect(chatMessageHtml('The <b>kitchen</b> light is <i>on</i>.')).toBe('The <b>kitchen</b> light is <i>on</i>.')
  })

  it('removes script', () => {
    const html = chatMessageHtml('Door: <img src="x" onerror="alert(1)"><script>alert(2)</script>open')

    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<script')
    expect(html).toContain('open')
  })

  it('removes styles and forms', () => {
    const html = chatMessageHtml(
      'x<style>body{display:none}</style><div style="position:fixed">y</div><form><input name="password"><button>Sign in</button></form>'
    )

    expect(html).not.toContain('<style')
    expect(html).not.toContain('style=')
    expect(html).not.toContain('<form')
    expect(html).not.toContain('<input')
    expect(html).not.toContain('<button')
  })
})
