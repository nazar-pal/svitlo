import { useRouter } from 'expo-router'
import { Button } from 'heroui-native'
import { View } from 'react-native'

import { useAuthSession } from '@/lib/auth/session'
import { useDeleteAccount } from '@/lib/auth/use-delete-account'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useTranslation } from '@/lib/i18n'

export function DrawerFooter() {
  const router = useRouter()
  const { status: sessionStatus, signOut } = useAuthSession()
  const { deleteAccount, isDeleting } = useDeleteAccount()
  const { run, isPending: isSigningOut } = useSingleFlight()
  const { t } = useTranslation()

  const isBusy = isDeleting || isSigningOut

  return (
    <View className="gap-2 px-5 pt-2 pb-4">
      {sessionStatus === 'expired' ? (
        <Button
          variant="primary"
          isDisabled={isBusy}
          onPress={() => router.push('/(protected)/re-auth')}
        >
          {t('common.signIn')}
        </Button>
      ) : null}
      <Button
        testID="drawer-sign-out"
        variant="danger-soft"
        isDisabled={isBusy}
        onPress={() => void run(signOut)}
      >
        {t('common.signOut')}
      </Button>
      <View className="flex-row flex-wrap justify-center">
        <Button
          testID="drawer-privacy-policy"
          size="sm"
          variant="ghost"
          onPress={() => router.push('/privacy-policy')}
        >
          {t('auth.privacyPolicy')}
        </Button>
        <Button
          testID="drawer-delete-account"
          size="sm"
          variant="ghost"
          isDisabled={isBusy}
          onPress={deleteAccount}
        >
          <Button.Label className="text-danger">
            {isDeleting ? t('account.deleting') : t('account.delete')}
          </Button.Label>
        </Button>
      </View>
    </View>
  )
}
