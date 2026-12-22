import { KeyboardToolbar } from 'react-native-keyboard-controller'

import { useTranslation } from '@/lib/i18n'

export function FormKeyboardToolbar() {
  const { t } = useTranslation()

  return (
    <KeyboardToolbar>
      <KeyboardToolbar.Prev />
      <KeyboardToolbar.Next />
      <KeyboardToolbar.Done text={t('common.done')} />
    </KeyboardToolbar>
  )
}
