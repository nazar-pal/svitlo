import { Stack } from 'expo-router'
import React from 'react'

import { ModalCloseButton } from '@/components/navigation/modal-close-button'
import { useTranslation } from '@/lib/i18n'

// Replaces the website's layout in the iOS app, where the privacy policy opens
// as a modal and needs a header with a close button.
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
