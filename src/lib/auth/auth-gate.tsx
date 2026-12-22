import { Stack } from 'expo-router'
import React from 'react'

import { AuthBootstrapScreen } from './auth-bootstrap-screen'
import { useAuthSession } from './session'
import type { AuthPhase } from './session/types'

const GROUP_BY_PHASE = {
  anonymous: '(auth)',
  'incomplete-profile': '(complete-profile)',
  authenticated: '(protected)'
} as const satisfies Record<Exclude<AuthPhase, 'loading'>, string>

export function AuthGate() {
  const { phase } = useAuthSession()

  if (phase === 'loading') return <AuthBootstrapScreen />

  // Without `redirectTo` the router replaces a blocked group with the first
  // open one, and `(web)` is always open.
  const currentGroup = GROUP_BY_PHASE[phase]

  return (
    <Stack screenOptions={{ headerShown: false }}>
      {Object.values(GROUP_BY_PHASE).map(group => (
        <Stack.Protected
          key={group}
          guard={group === currentGroup}
          redirectTo={currentGroup}
        >
          <Stack.Screen name={group} />
        </Stack.Protected>
      ))}
      {/* The privacy policy, reachable signed in or out. */}
      <Stack.Screen name="(web)" options={{ presentation: 'modal' }} />
    </Stack>
  )
}
