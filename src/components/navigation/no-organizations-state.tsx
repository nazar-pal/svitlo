import { useState } from 'react'
import { ScrollView } from 'react-native'

import { CreateOrgDialog } from '@/components/create-org-dialog'
import { EmptyState } from '@/components/empty-state'
import { useTranslation } from '@/lib/i18n'

import { PendingInvitationsSection } from './pending-invitations-section'

/** Tab content for a user without an organization: create one or join one. */
export function NoOrganizationsState() {
  const { t } = useTranslation()
  const [isCreateOpen, setIsCreateOpen] = useState(false)

  return (
    <>
      <ScrollView
        className="bg-background flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-7 px-5 pb-10"
      >
        <EmptyState
          testID="no-organizations"
          icon="building.2"
          title={t('home.noOrganizations')}
          description={t('home.noOrganizationsDesc')}
          actionLabel={t('drawer.createOrganization')}
          onAction={() => setIsCreateOpen(true)}
        />
        <PendingInvitationsSection />
      </ScrollView>

      <CreateOrgDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />
    </>
  )
}
