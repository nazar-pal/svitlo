import { Button, Dialog, useToast } from 'heroui-native'
import { View } from 'react-native'

import { BlurDialogOverlay } from '@/components/blur-dialog-overlay'

import { leaveOrganization } from '@/data/client/mutations'
import { getOrganization } from '@/data/client/queries'
import { runMutation } from '@/lib/alerts'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useTranslation } from '@/lib/i18n'
import { useLocalUserId } from '@/lib/powersync'

interface LeaveOrgDialogProps {
  orgId: string | null
  onClose: () => void
  onLeft?: () => void
}

export function LeaveOrgDialog({
  orgId,
  onClose,
  onLeft
}: LeaveOrgDialogProps) {
  const { t } = useTranslation()
  const userId = useLocalUserId()
  const { toast } = useToast()
  const { run, isPending } = useSingleFlight()
  const { data: orgs } = useDrizzleQuery(
    orgId ? getOrganization(orgId) : undefined
  )
  const orgName = orgs[0]?.name ?? ''
  const isOpen = !!orgId

  async function handleLeave() {
    if (!orgId) return
    await runMutation(() => leaveOrganization(userId, orgId), {
      feedback: 'warning',
      onSuccess: () => {
        toast.show({
          variant: 'warning',
          label: t('organization.leftOrg', { name: orgName })
        })
        onClose()
        onLeft?.()
      }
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
        <Dialog.Content>
          <Dialog.Close
            variant="ghost"
            className="self-end"
            aria-label={t('common.close')}
          />
          <View className="gap-5">
            <View className="gap-1.5">
              <Dialog.Title>{t('organization.leaveOrg')}</Dialog.Title>
              <Dialog.Description>
                {t('organization.leaveOrgDesc', { name: orgName })}
              </Dialog.Description>
            </View>

            <View className="flex-row justify-end gap-3">
              <Button variant="ghost" size="sm" onPress={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                variant="danger"
                size="sm"
                isDisabled={isPending}
                onPress={() => void run(handleLeave)}
              >
                {t('drawer.leave')}
              </Button>
            </View>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
