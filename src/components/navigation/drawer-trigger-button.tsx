import { DrawerActions } from 'expo-router/react-navigation'
import { Host, Button as SwiftButton } from '@expo/ui/swift-ui'
import { labelStyle } from '@expo/ui/swift-ui/modifiers'
import { useNavigation } from 'expo-router'
import { Pressable, View } from 'react-native'

import { useTranslation } from '@/lib/i18n'
import { usePendingInvitations } from '@/lib/hooks/use-pending-invitations'

export function DrawerTriggerButton() {
  const navigation = useNavigation()
  const { t } = useTranslation()
  const pendingInvitations = usePendingInvitations()

  return (
    <Pressable
      testID="drawer-toggle"
      onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
      hitSlop={8}
      accessibilityLabel={
        pendingInvitations.length > 0
          ? t('drawer.menuWithInvitations', {
              count: pendingInvitations.length
            })
          : t('common.menu')
      }
    >
      <View pointerEvents="none">
        <Host matchContents>
          <SwiftButton
            label={t('common.menu')}
            systemImage="line.3.horizontal"
            modifiers={[labelStyle('iconOnly')]}
          />
        </Host>
      </View>
      {pendingInvitations.length > 0 && (
        <View className="bg-danger uw-entering-zoom-in uw-entering-duration-200 absolute -top-1 -right-1 size-2 rounded-full" />
      )}
    </Pressable>
  )
}
