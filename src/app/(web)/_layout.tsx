import { Stack } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'

import { WebLocalePicker } from '@/components/web-locale-picker'
import { useTranslation } from '@/lib/i18n'

export default function WebLayout() {
  const { locale } = useTranslation()

  // An effect, because React does not render the <html> of the exported page.
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  return (
    <View className="flex-1">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="privacy-policy" />
      </Stack>
      <WebLocalePicker />
    </View>
  )
}
