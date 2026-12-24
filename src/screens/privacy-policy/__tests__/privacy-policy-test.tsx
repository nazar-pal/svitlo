import { act, render, screen } from '@testing-library/react-native'
import React from 'react'

import { type AppLocale, setLocaleChoice } from '@/lib/i18n'

import PrivacyPolicyPage from '../screen'
import PrivacyPolicyWebPage from '../web-page'

// Loaded with require because @types/react-dom is not installed.
const {
  renderToStaticMarkup
}: {
  renderToStaticMarkup: (element: React.ReactElement) => string
} = require('react-dom/server')

const LOCALES: AppLocale[] = ['en', 'uk']

describe('PrivacyPolicyPage', () => {
  afterEach(async () => {
    await act(async () => setLocaleChoice('auto'))
  })

  it.each(LOCALES)('names every service that receives data (%s)', async lng => {
    setLocaleChoice(lng)
    await render(<PrivacyPolicyPage />)

    for (const service of [
      'Apple',
      'Neon',
      'PowerSync',
      'Expo',
      'Google Gemini',
      'Resend'
    ])
      expect(screen.getAllByText(new RegExp(service)).length).toBeGreaterThan(0)

    expect(screen.getAllByText(/IP/).length).toBeGreaterThan(0)
  })

  it('is exported in English whatever language is chosen', () => {
    const english = renderToStaticMarkup(<PrivacyPolicyPage />)
    setLocaleChoice('uk')

    expect(renderToStaticMarkup(<PrivacyPolicyPage />)).toBe(english)
  })

  it('uses theme colours only, so it follows dark mode', async () => {
    const { toJSON } = await render(<PrivacyPolicyPage />)
    const tree = JSON.stringify(toJSON())

    expect(tree).toContain('bg-background')
    expect(tree).not.toMatch(/(bg|text|border)-(white|black|gray-)/)
  })
})

it('names its own address as the canonical one', () => {
  expect(renderToStaticMarkup(<PrivacyPolicyWebPage />)).toContain(
    '<link rel="canonical" href="https://svitlo.expo.app/privacy-policy"/>'
  )
})
