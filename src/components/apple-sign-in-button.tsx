import * as AppleAuthentication from 'expo-apple-authentication'
import { Spinner } from 'heroui-native'
import React from 'react'
import { View } from 'react-native'
import { useUniwind } from 'uniwind'

import { FormError } from '@/components/form-error'

interface AppleSignInButtonProps {
  isSigningIn: boolean
  error: string
  onPress: () => void
}

export function AppleSignInButton({
  isSigningIn,
  error,
  onPress
}: AppleSignInButtonProps) {
  // Apple asks for the white button on dark backgrounds.
  const isDark = useUniwind().theme === 'dark'

  return (
    <View className="gap-3">
      <View>
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={
            AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
          }
          buttonStyle={
            isDark
              ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
              : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={14}
          style={{ height: 52, width: '100%' }}
          onPress={onPress}
        />
        {isSigningIn && (
          <View className="absolute inset-0 items-center justify-center rounded-[14px] bg-black/60 dark:bg-white/60">
            <Spinner color={isDark ? 'black' : 'white'} />
          </View>
        )}
      </View>

      <FormError message={error} />
    </View>
  )
}
