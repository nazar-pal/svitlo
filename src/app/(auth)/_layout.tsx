import { Stack } from 'expo-router'
import React from 'react'

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="sign-in" />
      <Stack.Protected guard={__DEV__}>
        <Stack.Screen
          name="email-auth"
          options={{
            presentation: 'formSheet',
            sheetGrabberVisible: true,
            sheetAllowedDetents: 'fitToContents'
          }}
        />
      </Stack.Protected>
    </Stack>
  )
}
