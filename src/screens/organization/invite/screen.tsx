import { Text } from 'react-native'

import { useTranslation } from '@/lib/i18n'
import { FormField } from '@/components/form/form-field'
import { FormScreen } from '@/components/form/form-screen'
import { createInvitation } from '@/data/client/mutations'
import { insertInvitationSchema } from '@/data/shared/validation'
import { useAuthedParams } from '@/lib/hooks/use-authed-params'
import { useSheetForm, validateWithZod } from '@/lib/hooks/forms'

export default function InviteMemberScreen() {
  const ctx = useAuthedParams(['id'])
  if (!ctx) return null
  return <InviteForm userId={ctx.userId} orgId={ctx.params.id} />
}

function InviteForm({ userId, orgId }: { userId: string; orgId: string }) {
  const { t } = useTranslation()

  const { submit, formError, isSubmitting, bind } = useSheetForm({
    initial: { inviteeEmail: '' },
    build: values =>
      validateWithZod(insertInvitationSchema, {
        organizationId: orgId,
        inviteeEmail: values.inviteeEmail.trim().toLowerCase()
      }),
    mutate: input => createInvitation(userId, input)
  })

  const emailBinding = bind.text('inviteeEmail')

  return (
    <FormScreen
      onSubmit={submit}
      isSubmitting={isSubmitting}
      submitIcon="paperplane.fill"
      formError={formError}
    >
      <Text className="text-muted text-[15px] leading-5.5">
        {t('organization.inviteDesc')}
      </Text>

      <FormField
        binding={emailBinding}
        label={t('organization.emailAddress')}
        description={t('organization.inviteHint')}
        testID="invite-email-input"
        placeholder={t('organization.emailPlaceholder')}
        keyboardType="email-address"
        autoCapitalize="none"
        autoFocus
      />
    </FormScreen>
  )
}
