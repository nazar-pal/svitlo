import { act, render, screen } from '@testing-library/react-native'
import React from 'react'
import { Text } from 'react-native'

import { formatDate, setLocaleChoice, useTranslation } from '..'

// Loaded with require because @types/react-dom is not installed.
const {
  renderToStaticMarkup
}: {
  renderToStaticMarkup: (element: React.ReactElement) => string
} = require('react-dom/server')

function useSample() {
  const { t, locale } = useTranslation()
  const date = formatDate(new Date(2026, 11, 22), 'PP', locale)
  return `${locale}: ${t('common.cancel')}, ${date}`
}

const ENGLISH = 'en: Cancel, Dec 22, 2026'
const UKRAINIAN = 'uk: Скасувати, 22 груд. 2026 р.'

describe('useTranslation', () => {
  afterEach(async () => {
    await act(async () => setLocaleChoice('auto'))
  })

  it('starts in the chosen language in the app and follows a change', async () => {
    const Screen = () => <Text>{useSample()}</Text>
    setLocaleChoice('uk')
    await render(<Screen />)
    expect(screen.getByText(UKRAINIAN)).toBeTruthy()

    await act(async () => setLocaleChoice('en'))
    expect(screen.getByText(ENGLISH)).toBeTruthy()
  })

  // React hydrates with the same values it renders on the server, so another
  // language here means a hydration error in the browser.
  it('renders the exported website in English whatever is chosen', () => {
    const Page = () => <p>{useSample()}</p>
    setLocaleChoice('uk')

    expect(renderToStaticMarkup(<Page />)).toBe(`<p>${ENGLISH}</p>`)
  })
})
