import {
  Host,
  Button as SwiftButton,
  Image as SwiftImage,
  Menu as SwiftMenu
} from '@expo/ui/swift-ui'
import {
  accessibilityLabel,
  contentShape,
  frame,
  shapes
} from '@expo/ui/swift-ui/modifiers'
import type { DrawerContentComponentProps } from 'expo-router/drawer'
import { DrawerActions } from 'expo-router/react-navigation'
import { useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { ListGroup, Separator, useThemeColor } from 'heroui-native'
import { useState } from 'react'
import { View } from 'react-native'

import { CreateOrgDialog } from '@/components/create-org-dialog'
import { DeleteOrgDialog } from '@/components/delete-org-dialog'
import { LeaveOrgDialog } from '@/components/leave-org-dialog'
import { SectionHeader } from '@/components/section-header'
import { selection } from '@/lib/haptics'
import { useTranslation } from '@/lib/i18n'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useUserOrgs } from '@/lib/organization/use-user-orgs'

interface DrawerOrgSectionProps {
  navigation: DrawerContentComponentProps['navigation']
}

export function DrawerOrgSection({ navigation }: DrawerOrgSectionProps) {
  const router = useRouter()
  const { userOrgs, isAdmin } = useUserOrgs()
  const { selectedOrgId, setSelectedOrgId } = useSelectedOrg()
  const foregroundColor = useThemeColor('foreground')
  const accentColor = useThemeColor('accent')
  const [deleteOrgId, setDeleteOrgId] = useState<string | null>(null)
  const [leaveOrgId, setLeaveOrgId] = useState<string | null>(null)
  const [isCreateOrgOpen, setIsCreateOrgOpen] = useState(false)
  const { t } = useTranslation()

  // One view, because each closed dialog is an empty view that would otherwise
  // take a gap of its own in the drawer.
  return (
    <View>
      <View className="gap-2">
        <SectionHeader title={t('drawer.organization')} />
        <ListGroup>
          {userOrgs.map((org, index) => (
            <View key={org.id}>
              {index > 0 ? <Separator className="mx-4" /> : null}
              {/* The menu sits beside the row's tap area, not inside it, where the
                  row would swallow its taps. */}
              <View
                className={`flex-row items-center ${org.id === selectedOrgId ? 'bg-accent/10' : ''}`}
              >
                <ListGroup.Item
                  testID={`drawer-org-${org.name}`}
                  accessibilityRole="button"
                  accessibilityLabel={org.name}
                  accessibilityState={{ selected: org.id === selectedOrgId }}
                  className="flex-1"
                  onPress={() => {
                    selection()
                    setSelectedOrgId(org.id)
                  }}
                >
                  <ListGroup.ItemPrefix>
                    <View>
                      <SymbolView
                        name="building.2.fill"
                        size={20}
                        tintColor={foregroundColor}
                      />
                      {isAdmin(org.id) ? (
                        <View className="bg-background absolute -right-1 -bottom-1 rounded-full p-px">
                          <SymbolView
                            name="shield.fill"
                            size={10}
                            tintColor={accentColor}
                          />
                        </View>
                      ) : null}
                    </View>
                  </ListGroup.ItemPrefix>
                  <ListGroup.ItemContent>
                    <ListGroup.ItemTitle
                      className={
                        org.id === selectedOrgId ? 'font-semibold' : undefined
                      }
                    >
                      {org.name}
                    </ListGroup.ItemTitle>
                  </ListGroup.ItemContent>
                </ListGroup.Item>
                <OrgActionsMenu
                  orgName={org.name}
                  isAdmin={isAdmin(org.id)}
                  onRename={() => router.push(`/organization/${org.id}/rename`)}
                  onDelete={() => setDeleteOrgId(org.id)}
                  onLeave={() => setLeaveOrgId(org.id)}
                />
              </View>
            </View>
          ))}
          <Separator className="mx-4" />
          <ListGroup.Item
            testID="drawer-create-org"
            accessibilityRole="button"
            onPress={() => {
              navigation.dispatch(DrawerActions.closeDrawer())
              setIsCreateOrgOpen(true)
            }}
          >
            <ListGroup.ItemPrefix>
              <SymbolView name="plus" size={20} tintColor={foregroundColor} />
            </ListGroup.ItemPrefix>
            <ListGroup.ItemContent>
              <ListGroup.ItemTitle>
                {t('drawer.createOrganization')}
              </ListGroup.ItemTitle>
            </ListGroup.ItemContent>
          </ListGroup.Item>
        </ListGroup>
      </View>

      <CreateOrgDialog
        isOpen={isCreateOrgOpen}
        onClose={() => setIsCreateOrgOpen(false)}
      />

      <DeleteOrgDialog
        key={`delete-${deleteOrgId}`}
        orgId={deleteOrgId}
        onClose={() => setDeleteOrgId(null)}
        onDeleted={() => {
          router.navigate('/(protected)/(drawer)/(tabs)/(home)')
          navigation.dispatch(DrawerActions.closeDrawer())
        }}
      />

      <LeaveOrgDialog
        key={`leave-${leaveOrgId}`}
        orgId={leaveOrgId}
        onClose={() => setLeaveOrgId(null)}
        onLeft={() => {
          router.navigate('/(protected)/(drawer)/(tabs)/(home)')
          navigation.dispatch(DrawerActions.closeDrawer())
        }}
      />
    </View>
  )
}

interface OrgActionsMenuProps {
  orgName: string
  isAdmin: boolean
  onRename: () => void
  onDelete: () => void
  onLeave: () => void
}

function OrgActionsMenu({
  orgName,
  isAdmin,
  onRename,
  onDelete,
  onLeave
}: OrgActionsMenuProps) {
  const { t } = useTranslation()

  return (
    <Host matchContents>
      <SwiftMenu
        testID={`drawer-org-menu-${orgName}`}
        label={
          <SwiftImage
            systemName="ellipsis"
            modifiers={[
              frame({ width: 44, height: 44 }),
              contentShape(shapes.rectangle())
            ]}
          />
        }
        modifiers={[accessibilityLabel(`${t('common.actions')}, ${orgName}`)]}
      >
        {isAdmin ? (
          <>
            <SwiftButton
              testID="drawer-org-action-rename"
              label={t('drawer.rename')}
              systemImage="pencil"
              onPress={onRename}
            />
            <SwiftButton
              testID="drawer-org-action-delete"
              label={t('drawer.delete')}
              systemImage="trash"
              role="destructive"
              onPress={onDelete}
            />
          </>
        ) : (
          <SwiftButton
            testID="drawer-org-action-leave"
            label={t('drawer.leave')}
            systemImage="rectangle.portrait.and.arrow.right"
            role="destructive"
            onPress={onLeave}
          />
        )}
      </SwiftMenu>
    </Host>
  )
}
