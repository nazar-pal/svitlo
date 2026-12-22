import type { ErrorBoundaryProps } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import React, { useEffect } from 'react'
import { Pressable, Text, View } from 'react-native'

import { useTranslation } from '@/lib/i18n'

/**
 * Replaces the whole app after a render error, so it cannot rely on any
 * provider from the root layout.
 */
export function RootErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation()

  useEffect(() => {
    console.error('[app] render failed', error)
    void SplashScreen.hideAsync()
  }, [error])

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
      <Text className="text-foreground text-lg font-semibold">
        {t('startup.errorTitle')}
      </Text>
      <Text className="text-muted text-center text-sm">
        {t('startup.unexpectedError')}
      </Text>
      <Pressable
        accessibilityRole="button"
        className="px-6 py-3"
        onPress={() => void retry()}
      >
        <Text className="text-accent font-semibold">
          {t('startup.tryAgain')}
        </Text>
      </Pressable>
    </View>
  )
}
