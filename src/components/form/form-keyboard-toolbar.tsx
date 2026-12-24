import type { ComponentProps } from 'react'
import { Pressable } from 'react-native'
import {
  KeyboardToolbar,
  type KeyboardToolbarProps
} from 'react-native-keyboard-controller'

import { useTranslation } from '@/lib/i18n'

type ToolbarButtonProps = ComponentProps<
  NonNullable<KeyboardToolbarProps['button']>
>

export function FormKeyboardToolbar() {
  const { t } = useTranslation()

  return (
    <KeyboardToolbar>
      <KeyboardToolbar.Prev button={PreviousButton} />
      <KeyboardToolbar.Next button={NextButton} />
      <KeyboardToolbar.Done button={DoneButton} text={t('common.done')} />
    </KeyboardToolbar>
  )
}

function PreviousButton(props: ToolbarButtonProps) {
  const { t } = useTranslation()
  return (
    <ToolbarButton {...props} accessibilityLabel={t('common.previousField')} />
  )
}

function NextButton(props: ToolbarButtonProps) {
  const { t } = useTranslation()
  return <ToolbarButton {...props} accessibilityLabel={t('common.nextField')} />
}

function DoneButton(props: ToolbarButtonProps) {
  const { t } = useTranslation()
  return <ToolbarButton {...props} accessibilityLabel={t('common.done')} />
}

// Replaces the library's button, whose label and hint are always in English.
function ToolbarButton({
  accessibilityLabel,
  disabled,
  style,
  testID,
  onPress,
  children
}: ToolbarButtonProps) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      className="active:opacity-20"
      style={style}
      disabled={disabled}
      onPress={onPress}
    >
      {children}
    </Pressable>
  )
}
