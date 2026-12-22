import { Redirect } from 'expo-router'
import React from 'react'

import { useAuthSession } from '@/lib/auth/session'

// The landing page is web only. In the app this route is just another "/".
export default function NativeIndex() {
  const { phase } = useAuthSession()

  switch (phase) {
    case 'loading':
      return null
    case 'anonymous':
      return <Redirect href="/(auth)/sign-in" />
    case 'incomplete-profile':
      return <Redirect href="/(complete-profile)/complete-name" />
    case 'authenticated':
      return <Redirect href="/(protected)/(drawer)/(tabs)/(home)" />
    default:
      throw new Error(`unhandled auth phase: ${phase satisfies never}`)
  }
}
