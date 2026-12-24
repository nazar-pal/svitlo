import { SymbolView } from 'expo-symbols'
import { ListGroup, Separator, useThemeColor } from 'heroui-native'
import { useState } from 'react'
import { View } from 'react-native'

import { InvitationDialog } from '@/components/invitation-dialog'
import { SectionHeader } from '@/components/section-header'
import { usePendingInvitations } from '@/lib/hooks/use-pending-invitations'
import { useTranslation } from '@/lib/i18n'

export function PendingInvitationsSection() {
  const foregroundColor = useThemeColor('foreground')
  const [openIds, setOpenIds] = useState<string[]>([])
  const { t } = useTranslation()
  const pendingInvitations = usePendingInvitations()

  return (
    <>
      {pendingInvitations.length > 0 ? (
        <View className="gap-2">
          <SectionHeader title={t('drawer.invitations')} />
          <ListGroup>
            {pendingInvitations.map((details, index) => (
              <View key={details.id}>
                {index > 0 ? <Separator className="mx-4" /> : null}
                <ListGroup.Item
                  accessibilityRole="button"
                  onPress={() => setOpenIds([details.id])}
                >
                  <ListGroup.ItemPrefix>
                    <SymbolView
                      name="envelope.fill"
                      size={20}
                      tintColor={foregroundColor}
                    />
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle>{details.orgName}</ListGroup.ItemTitle>
                    <ListGroup.ItemDescription>
                      {t('drawer.invitedBy', { name: details.inviterName })}
                    </ListGroup.ItemDescription>
                  </ListGroup.ItemContent>
                  <ListGroup.ItemSuffix
                    iconProps={{ size: 14, color: foregroundColor }}
                  />
                </ListGroup.Item>
              </View>
            ))}
          </ListGroup>
        </View>
      ) : null}

      <InvitationDialog
        invitationIds={openIds}
        onClose={() => setOpenIds([])}
      />
    </>
  )
}
