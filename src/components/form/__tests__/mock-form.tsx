import type { ReactNode } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'

import type { TextBinding, ValueBinding } from '@/lib/hooks/forms/bind-field'

// Plain stand-ins for the form components, so a screen test can type into
// fields by label, press submit and read errors without the native UI.

interface FormScreenProps {
  onSubmit: () => void
  submitDisabled?: boolean
  formError?: string
  children: ReactNode
}

export const mockFormScreenModule = {
  FormScreen: ({
    onSubmit,
    submitDisabled,
    formError,
    children
  }: FormScreenProps) => (
    <View>
      {children}
      <Text>{formError}</Text>
      <Pressable testID="submit" disabled={submitDisabled} onPress={onSubmit} />
    </View>
  )
}

interface FormFieldProps {
  binding: TextBinding
  label: string
}

interface ValueFormFieldProps {
  binding: ValueBinding<unknown>
  children: (binding: ValueBinding<unknown>) => ReactNode
}

export const mockFormFieldModule = {
  FormField: ({ binding, label }: FormFieldProps) => (
    <View>
      <TextInput
        testID={label}
        value={binding.value}
        onChangeText={binding.onChangeText}
      />
      <Text>{binding.errorMessage}</Text>
    </View>
  ),
  ValueFormField: ({ binding, children }: ValueFormFieldProps) =>
    children(binding)
}

export const mockSwiftUiModule = {
  DatePicker: (props: object) => <View testID="date-picker" {...props} />,
  Host: ({ children }: { children: ReactNode }) => children
}
