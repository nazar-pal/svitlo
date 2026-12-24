import { cn } from 'heroui-native'
import type { ReactNode } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import {
  Host,
  Button as SwiftButton,
  Rectangle as SwiftRectangle
} from '@expo/ui/swift-ui'
import {
  accessibilityHint as accessibilityHintModifier,
  accessibilityLabel as accessibilityLabelModifier,
  buttonStyle,
  disabled as disabledModifier,
  opacity
} from '@expo/ui/swift-ui/modifiers'

// Workaround for an iOS 26 regression where a SwiftUI Menu's dismissal tap
// leaks to the JS Pressable underneath, firing its onPress. An invisible
// SwiftUI Button absorbs that tap at the native responder level. Only mounted
// on iOS 26+; earlier iOS and Android use a plain Pressable and pay zero
// native-host cost. Remove when Expo patches the underlying behavior.

const NEEDS_OVERLAY =
  Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26

const INVISIBLE = [opacity(0.001)]
const HOST_STYLE = [
  StyleSheet.absoluteFill,
  { pointerEvents: 'box-none' as const }
]

interface Props {
  onPress?: () => void
  disabled?: boolean
  className?: string
  /**
   * VoiceOver label for the button. Before iOS 26 it replaces the text of the
   * children; on iOS 26 they stay readable beside the button.
   */
  accessibilityLabel?: string
  /**
   * Label for the iOS 26 button alone, whose siblings stay readable. Older
   * versions read the children, so use it when those already say everything.
   */
  overlayLabel?: string
  accessibilityHint?: string
  children: ReactNode
}

export function NativeTapOverlay({
  onPress,
  disabled,
  className,
  accessibilityLabel,
  overlayLabel = accessibilityLabel,
  accessibilityHint,
  children
}: Props) {
  const dimmedClassName = cn(className, disabled && 'opacity-50')

  if (!NEEDS_OVERLAY || !onPress)
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled: !!disabled }}
        className={dimmedClassName}
      >
        {children}
      </Pressable>
    )

  const modifiers = [
    buttonStyle('plain'),
    ...(disabled ? [disabledModifier(true)] : []),
    ...(overlayLabel ? [accessibilityLabelModifier(overlayLabel)] : []),
    ...(accessibilityHint ? [accessibilityHintModifier(accessibilityHint)] : [])
  ]

  return (
    <View className={dimmedClassName}>
      {children}
      <Host style={HOST_STYLE} matchContents={false}>
        <SwiftButton onPress={onPress} modifiers={modifiers}>
          <SwiftRectangle modifiers={INVISIBLE} />
        </SwiftButton>
      </Host>
    </View>
  )
}
