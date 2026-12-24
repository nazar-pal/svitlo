import type { ReactNode } from 'react'
import { Pressable, type PressableProps, Text, View } from 'react-native'

// Plain stand-ins for the HeroUI dialog, so a dialog test can read its text
// and press its buttons without the native UI.

interface ChildrenProps {
  children: ReactNode
}

interface DialogProps extends ChildrenProps {
  isOpen: boolean
}

interface ButtonProps extends ChildrenProps {
  onPress?: () => void
  isDisabled?: boolean
  testID?: string
}

const Container = ({ children }: ChildrenProps) => <View>{children}</View>
const Label = ({ children }: ChildrenProps) => <Text>{children}</Text>

export const mockDialogModule = {
  Dialog: Object.assign(
    ({ isOpen, children }: DialogProps) =>
      isOpen ? <View>{children}</View> : null,
    {
      Portal: Container,
      Overlay: Container,
      Content: Container,
      // Like the library's, "Close" unless the caller passes its own label.
      Close: (props: PressableProps) => (
        <Pressable aria-label="Close" {...props} />
      ),
      Title: Label,
      Description: Label
    }
  ),
  Button: ({ children, onPress, isDisabled, testID }: ButtonProps) => (
    <Pressable testID={testID} disabled={isDisabled} onPress={onPress}>
      <Text>{children}</Text>
    </Pressable>
  ),
  useToast: () => ({ toast: { show: jest.fn() } })
}
