import { Button } from 'heroui-native'
import React, { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'

import { useAuthSession } from '@/lib/auth/session'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useTranslation } from '@/lib/i18n'

interface InitialSyncScreenProps {
  progress: { downloadedFraction: number } | null
}

// First-sync has no hard deadline of its own (unlike db-init), so hold the
// sign-out escape hatch back for 15 seconds to avoid scaring new users on
// a normal first-launch download.
const SIGN_OUT_DELAY_MS = 15_000

export function InitialSyncScreen({ progress }: InitialSyncScreenProps) {
  const { signOut } = useAuthSession()
  const { t } = useTranslation()
  const { run, isPending } = useSingleFlight()
  const [showSignOut, setShowSignOut] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setShowSignOut(true), SIGN_OUT_DELAY_MS)
    return () => clearTimeout(timer)
  }, [])

  const percentage = progress
    ? Math.round(progress.downloadedFraction * 100)
    : null

  return (
    <View className="bg-background flex-1 items-center justify-center gap-4 px-8">
      <ActivityIndicator size="small" />
      <Text className="text-muted text-sm">
        {percentage !== null
          ? t('startup.syncingProgress', { percentage })
          : t('startup.syncing')}
      </Text>
      {showSignOut ? (
        <View className="mt-6 items-center gap-2">
          <Text className="text-muted text-center text-xs">
            {t('startup.takingLong')}
          </Text>
          <Button
            variant="ghost"
            size="sm"
            isDisabled={isPending}
            onPress={() => void run(signOut)}
          >
            {t('common.signOut')}
          </Button>
        </View>
      ) : null}
    </View>
  )
}
