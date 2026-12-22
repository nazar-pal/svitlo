import { Stack } from 'expo-router'
import React from 'react'

import { ModalCloseButton } from '@/components/navigation/modal-close-button'
import { useTranslation } from '@/lib/i18n'

// The website's own layout renders DOM elements, which crash the iOS app.
export default function NativeWebLayout() {
  const { t } = useTranslation()

  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen
        name="privacy-policy"
        options={{
          title: t('auth.privacyPolicy'),
          headerLeft: () => <ModalCloseButton />
        }}
      />
    </Stack>
  )
}
