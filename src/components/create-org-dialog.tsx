import { Button, Dialog, useToast } from 'heroui-native'
import { View } from 'react-native'
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'

import { BlurDialogOverlay } from '@/components/blur-dialog-overlay'
import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form/form-field'

import { createOrganization } from '@/data/client/mutations'
import { getAllOrganizations } from '@/data/client/queries'
import { insertOrganizationSchema } from '@/data/shared/validation'
import { useForm, validateWithZod } from '@/lib/hooks/forms'
import { useTranslation } from '@/lib/i18n'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useLocalUser } from '@/lib/powersync'

interface CreateOrgDialogProps {
  isOpen: boolean
  onClose: () => void
}

export function CreateOrgDialog({ isOpen, onClose }: CreateOrgDialogProps) {
  const { t } = useTranslation()
  const localUser = useLocalUser()
  const { toast } = useToast()
  // Read here because portal children render outside SelectedOrgProvider.
  const { setSelectedOrgId } = useSelectedOrg()

  function handleCreated(org: { id: string; name: string }) {
    setSelectedOrgId(org.id)
    toast.show({
      variant: 'success',
      label: t('organization.orgCreated', { name: org.name })
    })
  }

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={open => {
        if (!open) onClose()
      }}
    >
      <Dialog.Portal>
        <BlurDialogOverlay />
        {localUser ? (
          <DialogBody
            userId={localUser.id}
            onCreated={handleCreated}
            onClose={onClose}
          />
        ) : null}
      </Dialog.Portal>
    </Dialog>
  )
}

function DialogBody({
  userId,
  onCreated,
  onClose
}: {
  userId: string
  onCreated: (org: { id: string; name: string }) => void
  onClose: () => void
}) {
  const { t } = useTranslation()

  const { submit, formError, isSubmitting, bind, form } = useForm({
    initial: { name: '' },
    build: values => validateWithZod(insertOrganizationSchema, values),
    mutate: async input => {
      // The mutation does not return the new id, so find the row it added.
      const knownOrgIds = new Set((await getAllOrganizations()).map(o => o.id))
      const result = await createOrganization(userId, input)
      if (!result.ok) return result

      const created = (await getAllOrganizations()).find(
        org => org.adminUserId === userId && !knownOrgIds.has(org.id)
      )
      if (created) onCreated(created)
      return result
    },
    onSuccess: () => close()
  })

  function close() {
    form.reset()
    onClose()
  }

  const nameBinding = bind.text('name')

  return (
    <KeyboardAvoidingView behavior="padding">
      <Dialog.Content>
        <Dialog.Close variant="ghost" className="self-end" />
        <View className="gap-5">
          <View className="gap-1.5">
            <Dialog.Title>{t('screens.newOrganization')}</Dialog.Title>
            <Dialog.Description>
              {t('organization.createDesc')}
            </Dialog.Description>
          </View>

          <FormField
            binding={nameBinding}
            label={t('organization.organizationName')}
            testID="create-org-name-input"
            placeholder={t('organization.namePlaceholder')}
            autoFocus
            variant="secondary"
          />

          <FormError message={formError} />

          <View className="flex-row justify-end gap-3">
            <Button variant="ghost" size="sm" onPress={close}>
              {t('common.cancel')}
            </Button>
            <Button
              testID="create-org-submit"
              size="sm"
              isDisabled={isSubmitting}
              onPress={submit}
            >
              {t('common.create')}
            </Button>
          </View>
        </View>
      </Dialog.Content>
    </KeyboardAvoidingView>
  )
}
