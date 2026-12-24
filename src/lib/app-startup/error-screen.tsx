import { Button } from 'heroui-native'
import React from 'react'
import { Text, View } from 'react-native'

import { useAuthSession } from '@/lib/auth/session'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useTranslation } from '@/lib/i18n'

interface StartupErrorScreenProps {
  onRetry: () => void
}

export function StartupErrorScreen({ onRetry }: StartupErrorScreenProps) {
  const { signOut } = useAuthSession()
  const { t } = useTranslation()
  const { run, isPending } = useSingleFlight()

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
      <Text className="text-foreground text-lg font-semibold">
        {t('startup.errorTitle')}
      </Text>
      <Text className="text-muted text-center text-sm">
        {t('startup.databaseError')}
      </Text>
      <View className="mt-4 w-full gap-2">
        <Button isDisabled={isPending} onPress={onRetry}>
          {t('startup.tryAgain')}
        </Button>
        <Button
          variant="ghost"
          isDisabled={isPending}
          onPress={() => void run(signOut)}
        >
          {t('common.signOut')}
        </Button>
      </View>
    </View>
  )
}
