import '../global.css'

import '@/lib/i18n'
import { Stack } from 'expo-router'
import { HeroUINativeProvider } from 'heroui-native'
import React from 'react'

export default function RootLayout() {
  return (
    <HeroUINativeProvider>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(web)" />
        {/* "(protected)" matches "/" as well. Unguarded, the browser opens it
            first and throws the prerendered landing page away. */}
        <Stack.Protected guard={false} redirectTo="(web)">
          <Stack.Screen name="(protected)" />
        </Stack.Protected>
      </Stack>
    </HeroUINativeProvider>
  )
}
