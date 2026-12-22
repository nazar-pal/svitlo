import React from 'react'
import { ActivityIndicator, Text, View } from 'react-native'

import { useTranslation } from '@/lib/i18n'

export function AuthBootstrapScreen() {
  const { t } = useTranslation()

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4">
      <ActivityIndicator size="small" />
      <Text className="text-muted text-sm">
        {t('startup.restoringSession')}
      </Text>
    </View>
  )
}
