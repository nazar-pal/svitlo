import { useToast } from 'heroui-native'
import { useEffect, useState } from 'react'

import { InvitationDialog } from '@/components/invitation-dialog'
import { getInvitationsByEmail } from '@/data/client/queries'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import { t } from '@/lib/i18n'
import { useLocalUser } from '@/lib/powersync'
import { storage } from '@/lib/storage'

const SEEN_IDS_KEY = 'seen-invitation-ids'

export function InvitationWatcher() {
  const email = useLocalUser()?.email.toLowerCase()

  // Mounted only once the email is known: a deferred query reports no rows and
  // `isLoading: false`, which would clear the seen ids on every launch and
  // announce all pending invitations again.
  return email ? <NewInvitationToaster key={email} email={email} /> : null
}

function NewInvitationToaster({ email }: { email: string }) {
  const { data: invitations, isLoading } = useDrizzleQuery(
    getInvitationsByEmail(email)
  )
  const { toast } = useToast()
  const [openIds, setOpenIds] = useState<string[]>([])

  useEffect(() => {
    if (isLoading) return

    // Kept on disk so each invitation is announced once, not on every launch.
    const seenIds = storage.getString(SEEN_IDS_KEY)?.split(',') ?? []
    const ids = invitations.map(inv => inv.id)
    storage.set(SEEN_IDS_KEY, ids.join(','))

    const newIds = ids.filter(id => !seenIds.includes(id))
    if (newIds.length === 0) return

    toast.show({
      variant: 'accent',
      placement: 'top',
      label: t('invitations.new', { count: newIds.length }),
      description: t('invitations.pending', { count: newIds.length }),
      actionLabel: t('invitations.view'),
      duration: 5000,
      onActionPress: ({ hide }) => {
        hide()
        setOpenIds(newIds)
      }
    })
  }, [invitations, isLoading, toast])

  return (
    <InvitationDialog invitationIds={openIds} onClose={() => setOpenIds([])} />
  )
}
