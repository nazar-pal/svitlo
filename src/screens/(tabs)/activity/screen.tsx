import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui'
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers'
import { parseISO } from 'date-fns'
import { BlurView } from 'expo-blur'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { Stack, useRouter } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Chip, ListGroup, Separator, useThemeColor } from 'heroui-native'
import { useRef, useState } from 'react'
import { type FlatList, View } from 'react-native'
import type { SwipeableRowRef } from '@/components/swipeable-row'
import Animated, {
  Extrapolation,
  FadeIn,
  LinearTransition,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { EmptyState } from '@/components/empty-state'
import { GeneratorScopeMenu } from '@/components/generator-scope-menu'
import { NativeTapOverlay } from '@/components/native-tap-overlay'
import { NoOrganizationsState } from '@/components/navigation/no-organizations-state'
import { SwipeableRow } from '@/components/swipeable-row'
import { formatDate, useTranslation } from '@/lib/i18n'
import { confirmDeleteRecord, confirmDeleteSession } from '@/lib/alerts'
import { type Filter, FILTERS } from '@/lib/activity-filters'
import { selection } from '@/lib/haptics'
import { type ActivityItem, useActivityData } from './lib/use-activity-data'

const ItemSeparator = () => <Separator className="mx-4" />

export default function ActivityScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const [filter, setFilter] = useState<Filter>('all')
  const [mutedColor, successColor, warningColor, backgroundColor] =
    useThemeColor(['muted', 'success', 'warning', 'background'])
  const isLiquidGlass = isLiquidGlassAvailable()
  const openRowRef = useRef<SwipeableRowRef | null>(null)

  const {
    userOrgs,
    isOrgsLoading,
    admin,
    userId,
    items,
    availableGenerators,
    effectiveScope,
    setGeneratorScope
  } = useActivityData(filter)

  const scrollRef = useRef<FlatList<ActivityItem>>(null)
  const insets = useSafeAreaInsets()
  const headerScrollOffset = insets.top + (isLiquidGlass ? 51 : 44)
  // The resting offset under the header, so the filter bar starts unshifted.
  const scrollY = useSharedValue(-headerScrollOffset)
  const scrollHandler = useAnimatedScrollHandler(event => {
    scrollY.set(event.contentOffset.y)
  })

  const closeOpenRow = () => openRowRef.current?.close()

  const stickyHeaderStyle = useAnimatedStyle(() => {
    return {
      transform: [
        {
          translateY: interpolate(
            scrollY.get(),
            [-headerScrollOffset, 0],
            [0, headerScrollOffset],
            Extrapolation.CLAMP
          )
        }
      ],
      backgroundColor: 'transparent'
    }
  })

  const renderItem = ({ item }: { item: ActivityItem }) => {
    const isSession = item.type === 'session'
    let kind: string = t('activity.maintenance')
    if (isSession)
      kind = item.isInProgress ? t('activity.active') : t('activity.run')
    const description = [
      item.userName,
      formatDate(parseISO(item.timestamp), t('formats.dateTimeShort')),
      ...(isSession ? [item.duration] : [item.templateName, item.record.notes])
    ]
      .filter(Boolean)
      .join(' · ')
    // Replaces the row's text for VoiceOver, so it has to carry all of it.
    const accessibilityLabel = `${kind} · ${item.generatorTitle} · ${description}`
    const onPress = item.canEdit
      ? () => {
          closeOpenRow()
          router.push(
            isSession
              ? `/activity/edit-session?sessionId=${item.id}`
              : `/activity/edit-maintenance?recordId=${item.id}`
          )
        }
      : undefined
    const onDelete = item.canEdit
      ? () =>
          isSession
            ? confirmDeleteSession(userId, item.id)
            : confirmDeleteRecord(userId, item.id)
      : undefined

    return (
      <SwipeableRow
        onDelete={onDelete}
        onPress={onPress}
        accessibilityLabel={accessibilityLabel}
        openRowRef={openRowRef}
      >
        <NativeTapOverlay
          onPress={onPress}
          accessibilityLabel={accessibilityLabel}
        >
          {isSession ? (
            <SessionItem
              item={item}
              kind={kind}
              description={description}
              mutedColor={mutedColor}
              successColor={successColor}
            />
          ) : (
            <MaintenanceItem
              item={item}
              kind={kind}
              description={description}
              warningColor={warningColor}
            />
          )}
        </NativeTapOverlay>
      </SwipeableRow>
    )
  }

  const pickerContent = (
    <Host style={{ height: 31 }}>
      <Picker<Filter>
        selection={filter}
        onSelectionChange={value => {
          selection()
          setFilter(value)
          if (scrollY.get() > 10)
            scrollRef.current?.scrollToOffset({
              offset: -30 - insets.top,
              animated: true
            })
        }}
        modifiers={[pickerStyle('segmented')]}
      >
        {FILTERS.map(f => (
          <SwiftText key={f} modifiers={[tag(f)]}>
            {t(`filters.${f}`)}
          </SwiftText>
        ))}
      </Picker>
    </Host>
  )

  const listHeader = (
    <View
      style={{ marginBottom: -headerScrollOffset }}
      pointerEvents="box-none"
    >
      <Animated.View style={stickyHeaderStyle}>
        <View className="pb-6">
          {isLiquidGlass ? (
            <GlassView
              style={{
                borderRadius: 80,
                height: 32,
                marginHorizontal: 16,
                marginTop: 16,
                width: 'auto'
              }}
            >
              {pickerContent}
            </GlassView>
          ) : (
            <BlurView
              tint="systemMaterial"
              intensity={100}
              style={{
                marginHorizontal: 16,
                marginTop: 16,
                borderRadius: 10,
                overflow: 'hidden'
              }}
            >
              {pickerContent}
            </BlurView>
          )}
        </View>
      </Animated.View>
      <View style={{ height: headerScrollOffset }} pointerEvents="none" />
    </View>
  )

  if (userOrgs.length === 0)
    return (
      <>
        <Stack.Screen options={{ headerRight: undefined }} />
        {isOrgsLoading ? null : <NoOrganizationsState />}
      </>
    )

  return (
    <>
      <Stack.Screen
        options={{
          headerRight:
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
        }}
      />
      <Animated.FlatList
        testID="activity-screen"
        ref={scrollRef}
        style={{ backgroundColor }}
        contentInsetAdjustmentBehavior="automatic"
        scrollToOverflowEnabled
        onScroll={scrollHandler}
        onScrollBeginDrag={closeOpenRow}
        data={items}
        // The default keeps 21 screens of gesture-heavy rows mounted.
        windowSize={7}
        itemLayoutAnimation={LinearTransition}
        keyExtractor={(item: ActivityItem) => item.id}
        ListHeaderComponent={listHeader}
        stickyHeaderIndices={[0]}
        ItemSeparatorComponent={ItemSeparator}
        ListEmptyComponent={
          <EmptyState
            testID="activity-empty"
            icon="clock.arrow.circlepath"
            title={t('activity.noActivity')}
            description={t('activity.noActivityDesc')}
          />
        }
        renderItem={renderItem}
      />
    </>
  )
}

// The rows ignore touches: ListGroup.Item is a Pressable and, before iOS 26,
// would take the tap from the NativeTapOverlay around it.
function SessionItem({
  item,
  kind,
  description,
  mutedColor,
  successColor
}: {
  item: Extract<ActivityItem, { type: 'session' }>
  kind: string
  description: string
  mutedColor: string
  successColor: string
}) {
  return (
    <Animated.View entering={FadeIn.duration(200)} pointerEvents="none">
      <ListGroup.Item>
        <ListGroup.ItemPrefix>
          <SymbolView
            name="bolt.fill"
            size={16}
            tintColor={item.isInProgress ? successColor : mutedColor}
          />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{item.generatorTitle}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <Chip
          size="sm"
          variant="soft"
          color={item.isInProgress ? 'success' : undefined}
        >
          {kind}
        </Chip>
      </ListGroup.Item>
    </Animated.View>
  )
}

function MaintenanceItem({
  item,
  kind,
  description,
  warningColor
}: {
  item: Extract<ActivityItem, { type: 'maintenance' }>
  kind: string
  description: string
  warningColor: string
}) {
  return (
    <Animated.View entering={FadeIn.duration(200)} pointerEvents="none">
      <ListGroup.Item>
        <ListGroup.ItemPrefix>
          <SymbolView name="wrench.fill" size={16} tintColor={warningColor} />
        </ListGroup.ItemPrefix>
        <ListGroup.ItemContent>
          <ListGroup.ItemTitle>{item.generatorTitle}</ListGroup.ItemTitle>
          <ListGroup.ItemDescription>{description}</ListGroup.ItemDescription>
        </ListGroup.ItemContent>
        <Chip size="sm" variant="soft" color="warning">
          {kind}
        </Chip>
      </ListGroup.Item>
    </Animated.View>
  )
}
