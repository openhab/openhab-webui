// @vitest-environment-options {"url":"https://openhab.test/page/home"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearBasicCredentials, setBasicCredentials } from './auth'
import media from './media'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockResolvedValue(new Response(new Blob(['image'], { type: 'image/png' })))
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  clearBasicCredentials()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('without basic credentials', () => {
  it.each(['/static/plan.png', 'https://images.test/plan.png'])('should return %s without requesting it', async (url) => {
    expect(await media.getImage(url)).toBe(url)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('with basic credentials', () => {
  beforeEach(async () => {
    await setBasicCredentials('user', 'secret')
  })

  it.each([
    '/static/plan.png',
    'plan.png',
    '//openhab.test/static/plan.png',
    'https://openhab.test/static/plan.png',
    'https://OPENHAB.test:443/plan.png'
  ])('should request %s from openHAB with the credentials', async (url) => {
    expect(await media.getImage(url)).toMatch(/^data:/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [requestedUrl, init] = fetchMock.mock.calls[0]!
    expect(requestedUrl).toBe(url)
    expect(new Headers(init?.headers).get('Authorization')).toBe('Basic ' + btoa('user:secret'))
  })

  it('should request icons with the credentials', async () => {
    expect(await media.getIcon('light', 'svg', 'ON')).toMatch(/^data:/)
    const [requestedUrl, init] = fetchMock.mock.calls[0]!
    expect(requestedUrl).toBe('/icon/light?format=svg&anyFormat=true&state=ON')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Basic ' + btoa('user:secret'))
  })

  it.each([
    'https://images.test/plan.png',
    '//images.test/plan.png',
    '/\\images.test/plan.png',
    'http://openhab.test/plan.png',
    'https://openhab.test:8443/plan.png',
    'https://openhab.test.images.test/plan.png',
    'https://openhab.test@images.test/plan.png',
    'data:image/png;base64,aW1hZ2U=',
    'https://'
  ])('should leave loading %s to the browser', async (url) => {
    expect(await media.getImage(url)).toBe(url)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
