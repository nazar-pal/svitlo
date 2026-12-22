import { SymbolView } from 'expo-symbols'
import { Button, Surface, useThemeColor } from 'heroui-native'
import { Stack, useRouter } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { GeneratorScopeMenu } from '@/components/generator-scope-menu'
import { NativeTapOverlay } from '@/components/native-tap-overlay'
import { NoOrganizationsState } from '@/components/navigation/no-organizations-state'
import { SectionHeader } from '@/components/section-header'
import { useTranslation } from '@/lib/i18n'
import {
  formatMaintenanceLabel,
  type MaintenanceItemInfo
} from '@/lib/maintenance/due'

import type { Generator } from '@/data/client/db-schema'
import { useMaintenanceTabData } from './lib/use-maintenance-tab-data'

export default function MaintenanceScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const {
    userOrgs,
    isOrgsLoading,
    admin,
    availableGenerators,
    effectiveScope,
    setGeneratorScope,
    overdue,
    dueSoon,
    upcoming,
    isEmpty,
    generatorsById
  } = useMaintenanceTabData()

  if (userOrgs.length === 0)
    return (
      <>
        <Stack.Screen options={{ headerRight: undefined }} />
        {isOrgsLoading ? null : <NoOrganizationsState />}
      </>
    )

  const headerRight =
    availableGenerators.length > 1
      ? () => (
          <GeneratorScopeMenu
            admin={admin}
            availableGenerators={availableGenerators}
            effectiveScope={effectiveScope}
            onSelect={setGeneratorScope}
          />
        )
      : undefined

  if (isEmpty)
    return (
      <>
        <Stack.Screen options={{ headerRight }} />
        <View className="bg-background flex-1 items-center justify-center px-5 pb-10">
          <NoMaintenance
            admin={admin}
            hasGenerators={availableGenerators.length > 0}
            generatorIdsInScope={[...generatorsById.keys()]}
          />
        </View>
      </>
    )

  return (
    <>
      <Stack.Screen options={{ headerRight }} />
      <ScrollView
        testID="maintenance-screen"
        className="bg-background flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="px-5 pb-10 pt-4"
      >
        <View className="mx-auto w-full max-w-150">
          {[
            { title: t('maintenanceTab.overdue'), items: overdue },
            { title: t('maintenanceTab.dueSoon'), items: dueSoon },
            { title: t('maintenanceTab.upcoming'), items: upcoming }
          ].map(({ title, items }) =>
            items.length > 0 ? (
              <View key={title} className="mb-6">
                <SectionHeader title={title} />
                <View className="mt-1 gap-3">
                  {items.map(item => (
                    <MaintenanceListItem
                      key={item.templateId}
                      item={item}
                      generator={generatorsById.get(item.generatorId)}
                      onOpen={() =>
                        router.push(
                          `/generator/${item.generatorId}/template-details?templateId=${item.templateId}`
                        )
                      }
                      onRecord={() =>
                        router.push(
                          `/generator/${item.generatorId}/record-maintenance?templateId=${item.templateId}`
                        )
                      }
                    />
                  ))}
                </View>
              </View>
            ) : null
          )}
        </View>
      </ScrollView>
    </>
  )
}

function NoMaintenance({
  admin,
  hasGenerators,
  generatorIdsInScope
}: {
  admin: boolean
  hasGenerators: boolean
  generatorIdsInScope: string[]
}) {
  const router = useRouter()
  const { t } = useTranslation()
  const shared = {
    testID: 'maintenance-empty',
    icon: 'wrench',
    title: t('maintenanceTab.noMaintenance')
  }

  if (!admin)
    return (
      <EmptyState
        {...shared}
        description={t('maintenanceTab.noMaintenanceMember')}
      />
    )

  if (!hasGenerators)
    return (
      <EmptyState
        {...shared}
        description={t('maintenanceTab.noMaintenanceNoGenerators')}
        actionLabel={t('home.addGenerator')}
        onAction={() => router.push('/generator/create')}
      />
    )

  // With several generators in scope there is no single one to add a task to.
  const generatorId =
    generatorIdsInScope.length === 1 ? generatorIdsInScope[0] : undefined
  return (
    <EmptyState
      {...shared}
      description={t('maintenanceTab.noMaintenanceDesc')}
      actionLabel={generatorId ? t('screens.newTask') : undefined}
      onAction={
        generatorId
          ? () => router.push(`/generator/${generatorId}/create-template`)
          : undefined
      }
    />
  )
}

function MaintenanceListItem({
  item,
  generator,
  onOpen,
  onRecord
}: {
  item: MaintenanceItemInfo
  generator: Generator | undefined
  onOpen: () => void
  onRecord: () => void
}) {
  const { t } = useTranslation()
  const [mutedColor, dangerColor, warningColor] = useThemeColor([
    'muted',
    'danger',
    'warning'
  ])

  const { urgency } = item

  const iconColor =
    urgency === 'overdue'
      ? dangerColor
      : urgency === 'due_soon'
        ? warningColor
        : mutedColor

  const iconBgClass =
    urgency === 'overdue'
      ? 'bg-danger/15'
      : urgency === 'due_soon'
        ? 'bg-warning/15'
        : 'bg-default'

  const statusText = formatMaintenanceLabel(item, t)
  const generatorTitle =
    generator?.title ?? t('maintenanceTab.unknownGenerator')

  const statusColorClass =
    urgency === 'overdue'
      ? 'text-danger'
      : urgency === 'due_soon'
        ? 'text-warning'
        : 'text-muted'

  return (
    <Surface variant="secondary">
      {/* Record sits beside the row's tap area, not inside it: on iOS 26 the
          overlay would swallow its taps. */}
      <View className="flex-row items-center gap-3">
        <View testID="maintenance-item" className="flex-1">
          <NativeTapOverlay
            onPress={onOpen}
            accessibilityLabel={`${item.taskName}, ${generatorTitle}, ${statusText}`}
            className="flex-row items-center gap-3 active:opacity-80"
          >
            <View
              className={`${iconBgClass} size-10 items-center justify-center rounded-xl`}
            >
              <SymbolView name="wrench.fill" size={20} tintColor={iconColor} />
            </View>

            <View className="flex-1 gap-1">
              <Text
                className="text-foreground text-[17px] font-semibold"
                numberOfLines={2}
              >
                {item.taskName}
              </Text>
              <Text className="text-muted text-[13px]" numberOfLines={3}>
                {generatorTitle}
                {' · '}
                <Text className={statusColorClass}>{statusText}</Text>
              </Text>
            </View>

            {urgency === 'ok' ? (
              <SymbolView
                name="chevron.right"
                size={14}
                tintColor={mutedColor}
              />
            ) : null}
          </NativeTapOverlay>
        </View>

        {urgency !== 'ok' && (
          <Button
            variant={urgency === 'overdue' ? 'primary' : 'outline'}
            size="sm"
            onPress={onRecord}
          >
            {t('maintenanceTab.record')}
          </Button>
        )}
      </View>
    </Surface>
  )
}
