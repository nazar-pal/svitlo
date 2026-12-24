import React from 'react'

import { setLocaleChoice } from '@/lib/i18n'

import LandingScreen from '../screen'

// Loaded with require because @types/react-dom is not installed.
const {
  renderToStaticMarkup
}: {
  renderToStaticMarkup: (element: React.ReactElement) => string
} = require('react-dom/server')

const mockLinks: { APP_STORE_URL: string | null; TESTFLIGHT_URL: string } = {
  APP_STORE_URL: null,
  TESTFLIGHT_URL: 'https://testflight.example.com/join'
}

jest.mock('../landing.css', () => ({}))
jest.mock('../download-links', () => ({
  get APP_STORE_URL() {
    return mockLinks.APP_STORE_URL
  },
  get TESTFLIGHT_URL() {
    return mockLinks.TESTFLIGHT_URL
  }
}))
// Outside a browser motion fails to attach its listeners, and the animations do
// not matter here, so render the plain element.
jest.mock('motion/react', () => {
  const { createElement } = jest.requireActual('react')
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) => children,
    motion: new Proxy(
      {},
      {
        get:
          (_target, tag) =>
          ({ children }: { children?: React.ReactNode }) =>
            createElement(tag, null, children)
      }
    )
  }
})

describe('LandingScreen', () => {
  afterEach(() => {
    jest.useRealTimers()
    mockLinks.APP_STORE_URL = null
    setLocaleChoice('auto')
  })

  it('offers the TestFlight beta until the App Store listing is live', () => {
    const html = renderToStaticMarkup(<LandingScreen />)

    expect(html).toContain(`href="${mockLinks.TESTFLIGHT_URL}"`)
    expect(html).toContain('Try on TestFlight')
  })

  it('replaces the beta with the App Store listing once it is set', () => {
    mockLinks.APP_STORE_URL = 'https://apps.apple.com/app/id0'
    const html = renderToStaticMarkup(<LandingScreen />)

    expect(html).toContain(`href="${mockLinks.APP_STORE_URL}"`)
    expect(html).not.toContain('TestFlight')
    expect(html).not.toContain(mockLinks.TESTFLIGHT_URL)
  })

  it('gives the page a title and a description', () => {
    const html = renderToStaticMarkup(<LandingScreen />)

    expect(html).toMatch(/<title>Svitlo[^<]+<\/title>/)
    expect(html).toMatch(/<meta name="description" content="[^"]+"/)
  })

  it('is exported in English whatever language is chosen', () => {
    const english = renderToStaticMarkup(<LandingScreen />)
    setLocaleChoice('uk')

    expect(renderToStaticMarkup(<LandingScreen />)).toBe(english)
  })

  it('is exported without the year, which may change before the next export', () => {
    // Loaded again for each year, so that a year read on import is noticed too.
    const exportIn = (year: number) => {
      jest.useFakeTimers({ now: new Date(year, 5, 1) })
      let html = ''
      jest.isolateModules(() => {
        const { createElement } = require('react')
        const { renderToStaticMarkup } = require('react-dom/server')
        html = renderToStaticMarkup(createElement(require('../screen').default))
      })
      return html
    }

    expect(exportIn(2026)).toContain('Svitlo')
    expect(exportIn(2027)).toBe(exportIn(2026))
  })
})
