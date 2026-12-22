import { Button, Dialog, useToast } from 'heroui-native'
import { useState } from 'react'
import { View } from 'react-native'
import Animated, { Keyframe } from 'react-native-reanimated'

import { BlurDialogOverlay } from '@/components/blur-dialog-overlay'

import { acceptInvitation, declineInvitation } from '@/data/client/mutations'
import { getInvitationsByEmail } from '@/data/client/queries'
import { runMutation } from '@/lib/alerts'
import { useTranslation } from '@/lib/i18n'
import {
  usePendingInvitations,
  type InvitationDetails
} from '@/lib/hooks/use-pending-invitations'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useLocalUser, useLocalUserId } from '@/lib/powersync'

const slideInFromRight = new Keyframe({
  0: { opacity: 0, transform: [{ translateX: 50 }] },
  100: { opacity: 1, transform: [{ translateX: 0 }] }
}).duration(250)

const slideOutToLeft = new Keyframe({
  0: { opacity: 1, transform: [{ translateX: 0 }] },
  100: { opacity: 0, transform: [{ translateX: -50 }] }
}).duration(200)

// Slightly longer than the slide, so the second tap of a double tap cannot
// answer the invitation that has just moved into place.
const NEXT_STEP_GUARD_MS = 300

interface InvitationDialogProps {
  invitationIds: string[]
  onClose: () => void
}

/**
 * Walks through the given invitations. Names are read live because they can
 * sync after the invitation, and one cancelled by its admin drops out.
 */
export function InvitationDialog({
  invitationIds,
  onClose
}: InvitationDialogProps) {
  const { t } = useTranslation()
  const { toast } = useToast()
  const userId = useLocalUserId()
  const userEmail = useLocalUser()?.email ?? ''
  const { setSelectedOrgId } = useSelectedOrg()
  const pendingInvitations = usePendingInvitations()
  const { run, isPending } = useSingleFlight()
  const [answeredIds, setAnsweredIds] = useState<string[]>([])
  const [lastShown, setLastShown] = useState<InvitationDetails>()

  const queue = pendingInvitations
    .filter(
      inv => invitationIds.includes(inv.id) && !answeredIds.includes(inv.id)
    )
    .sort((a, b) => invitationIds.indexOf(a.id) - invitationIds.indexOf(b.id))
  const current = queue.at(0)

  if (
    current &&
    (current.id !== lastShown?.id ||
      current.orgName !== lastShown.orgName ||
      current.inviterName !== lastShown.inviterName)
  )
    setLastShown(current)

  // Keeps the text in place while the dialog fades out.
  const shown = current ?? lastShown
  const total = invitationIds.length
  const position = shown ? invitationIds.indexOf(shown.id) : 0

  function close() {
    setAnsweredIds([])
    onClose()
  }

  async function advance(answered: InvitationDetails) {
    if (queue.length <= 1) {
      close()
      return
    }
    setAnsweredIds(prev => [...prev, answered.id])
    await new Promise(resolve => setTimeout(resolve, NEXT_STEP_GUARD_MS))
  }

  async function handleAccept() {
    if (!current) return
    const rows = await getInvitationsByEmail(userEmail.toLowerCase())
    const organizationId = rows.find(r => r.id === current.id)?.organizationId

    await runMutation(() => acceptInvitation(userId, userEmail, current.id), {
      onSuccess: async () => {
        if (organizationId) setSelectedOrgId(organizationId)
        toast.show({
          variant: 'success',
          label: t('organization.joinedOrg', { name: current.orgName })
        })
        await advance(current)
      }
    })
  }

  async function handleDecline() {
    if (!current) return
    await runMutation(() => declineInvitation(userEmail, current.id), {
      feedback: 'warning',
      onSuccess: () => advance(current)
    })
  }

  return (
    <Dialog
      isOpen={current !== undefined}
      onOpenChange={open => {
        if (!open) close()
      }}
    >
      <Dialog.Portal>
        <BlurDialogOverlay />
        <Dialog.Content>
          <Dialog.Close variant="ghost" className="self-end" />
          <View className="overflow-hidden">
            <Animated.View
              key={shown?.id}
              entering={
                total > 1 && position > 0 ? slideInFromRight : undefined
              }
              exiting={total > 1 ? slideOutToLeft : undefined}
            >
              <View className="mb-5 gap-1.5">
                <Dialog.Title>{t('organization.orgInvitation')}</Dialog.Title>
                {shown && (
                  <Dialog.Description>
                    {t('organization.invitedToJoin', {
                      inviter: shown.inviterName,
                      org: shown.orgName
                    })}
                  </Dialog.Description>
                )}
              </View>
              <View className="flex-row justify-end gap-3">
                <Button
                  testID="invitation-decline"
                  variant="ghost"
                  size="sm"
                  isDisabled={isPending}
                  onPress={() => void run(handleDecline)}
                >
                  {t('organization.decline')}
                </Button>
                <Button
                  testID="invitation-accept"
                  variant="primary"
                  size="sm"
                  isDisabled={isPending}
                  onPress={() => void run(handleAccept)}
                >
                  {t('organization.accept')}
                </Button>
              </View>
            </Animated.View>
          </View>
          {total > 1 && (
            <View className="mt-4 flex-row justify-center gap-1.5">
              {invitationIds.map((id, i) => (
                <View
                  key={id}
                  className={`size-1.5 rounded-full ${i === position ? 'bg-accent' : 'bg-muted/30'}`}
                />
              ))}
            </View>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
