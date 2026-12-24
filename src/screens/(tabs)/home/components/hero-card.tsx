import type { ComponentProps, ReactNode } from 'react'
import { SymbolView } from 'expo-symbols'
import { useThemeColor } from 'heroui-native'
import { ScrollView, Text, View } from 'react-native'

import { NativeTapOverlay } from '@/components/native-tap-overlay'
import { SkiaProgressBar } from '@/components/skia-progress-bar'
import type { Generator } from '@/data/client/db-schema'
import { startSession, stopSession } from '@/data/client/mutations'
import type { MutationResult } from '@/data/shared/result'
import { confirmRestingStart, runMutation } from '@/lib/alerts'
import {
  GENERATOR_STATUS_KEYS,
  type GeneratorStatus,
  type GeneratorStatusInfo
} from '@/lib/generator/status'
import { useElapsedTimer } from '@/lib/generator/use-elapsed-time'
import { useRestCountdown } from '@/lib/generator/use-rest-countdown'
import { useSingleFlight } from '@/lib/hooks/use-single-flight'
import { useTranslation } from '@/lib/i18n'
import {
  formatMaintenanceLabel,
  type MaintenanceUrgency,
  type NextMaintenanceCardInfo
} from '@/lib/maintenance/due'
import { formatHours } from '@/lib/utils/time'

import { formatAssignedNames } from '../lib/format-assigned-names'
import { IdlePulse } from './idle-pulse'

// The control flips between start and stop under the finger, so the second tap
// of a double tap would undo the first.
const TOGGLE_COOLDOWN_MS = 1000

export interface HeroCardItem {
  generator: Generator
  statusInfo: GeneratorStatusInfo
  nextMaintenance: NextMaintenanceCardInfo | null
  canOperate: boolean
  isMyActiveSession: boolean
  lifetimeHours: number
  assignedUserNames: string[]
}

interface ClockProps {
  /** On screen and centred: the only card that ticks and animates. */
  isActive: boolean
  /** Changing it refreshes the time shown by inactive cards. */
  clockSampleKey: string
}

interface HeroCardProps extends ClockProps {
  item: HeroCardItem
  userId: string
  isCurrent: boolean
}

function statusColorClass(status: GeneratorStatus): string {
  switch (status) {
    case 'running':
      return 'text-success/60'
    case 'resting':
      return 'text-warning/60'
    case 'available':
      return 'text-accent/60'
    default:
      throw new Error(`Unknown status: ${status satisfies never}`)
  }
}

function maintenanceLabelColor(urgency: MaintenanceUrgency): string {
  if (urgency === 'overdue') return 'text-danger'
  if (urgency === 'due_soon') return 'text-warning'
  return 'text-muted'
}

function StatusHeader({
  status,
  isMyActiveSession,
  isCurrent
}: {
  status: GeneratorStatus
  isMyActiveSession: boolean
  isCurrent: boolean
}) {
  const { t } = useTranslation()
  const successColor = useThemeColor('success')

  return (
    <View className="flex-row items-center">
      {isMyActiveSession ? (
        <View className="flex-row items-center gap-1.5">
          <View className="bg-success/15 size-5 items-center justify-center rounded-md">
            <SymbolView name="bolt.fill" size={10} tintColor={successColor} />
          </View>
          <Text className="text-success text-xs font-semibold tracking-wide uppercase">
            {t('home.myActiveSession')}
          </Text>
        </View>
      ) : null}
      <Text
        testID={isCurrent ? 'home-status-label' : undefined}
        className={`${statusColorClass(status)} ml-auto text-xs font-semibold tracking-widest uppercase`}
      >
        {t(GENERATOR_STATUS_KEYS[status])}
      </Text>
    </View>
  )
}

type SymbolName = ComponentProps<typeof SymbolView>['name']

function InfoRow({
  icon,
  iconBgClass,
  iconColor,
  children
}: {
  icon: SymbolName
  iconBgClass?: string
  iconColor: string
  children: ReactNode
}) {
  return (
    <View className="bg-background flex-row items-center gap-2.5 px-3.5 py-3">
      <View
        className={`${iconBgClass ?? 'bg-default'} size-8 items-center justify-center rounded-lg`}
      >
        <SymbolView name={icon} size={15} tintColor={iconColor} />
      </View>
      <Text className="text-muted flex-1 text-sm" numberOfLines={1}>
        {children}
      </Text>
    </View>
  )
}

function TimerText({
  colorClass,
  children
}: {
  colorClass: string
  children: string
}) {
  return (
    <Text
      className={`text-center text-[52px] leading-none font-bold tracking-tight ${colorClass}`}
      style={{ fontVariant: ['tabular-nums'] }}
      numberOfLines={1}
      adjustsFontSizeToFit
      maxFontSizeMultiplier={1.3}
    >
      {children}
    </Text>
  )
}

interface DisplayProps extends ClockProps {
  isCurrent: boolean
}

function RunningDisplay({
  startedAt,
  consecutiveRunHours,
  maxConsecutiveRunHours,
  runWarningThresholdPct,
  isCurrent,
  isActive,
  clockSampleKey
}: DisplayProps & {
  startedAt: string
  consecutiveRunHours: number
  maxConsecutiveRunHours: number
  runWarningThresholdPct: number
}) {
  const { t } = useTranslation()
  const successColor = useThemeColor('success')

  const { elapsedTimeStr, elapsedHours } = useElapsedTimer(
    startedAt,
    isActive,
    clockSampleKey
  )

  const totalRunHours = consecutiveRunHours + elapsedHours
  const progress = Math.min(totalRunHours / maxConsecutiveRunHours, 1)
  const warningFraction = runWarningThresholdPct / 100

  const timeColor =
    progress >= 1
      ? 'text-danger'
      : progress >= warningFraction
        ? 'text-warning'
        : 'text-success'

  return (
    <>
      <TimerText colorClass={timeColor}>{elapsedTimeStr}</TimerText>

      <View className="size-24 items-center justify-center">
        {isCurrent ? (
          <IdlePulse color={successColor} active={isActive} />
        ) : null}
        <View className="border-success/20 bg-success/8 size-18 items-center justify-center rounded-full border">
          <SymbolView name="stop.fill" size={28} tintColor={successColor} />
        </View>
      </View>

      <Text className="text-success text-base font-medium">
        {t('generator.tapToStop')}
      </Text>

      <View className="w-full gap-1.5">
        <View className="bg-default h-2.5 overflow-hidden rounded-full">
          <SkiaProgressBar
            progress={progress}
            warningFraction={warningFraction}
            height={10}
          />
        </View>
        <View className="flex-row justify-between">
          <Text className="text-muted text-xs">
            {t('generator.elapsed', {
              hours: formatHours(totalRunHours, t)
            })}
          </Text>
          <Text className="text-muted text-xs">
            {t('generator.max', {
              hours: formatHours(maxConsecutiveRunHours, t)
            })}
          </Text>
        </View>
      </View>
    </>
  )
}

function RestingDisplay({
  restEndsAt,
  requiredRestHours,
  isCurrent,
  isActive,
  clockSampleKey
}: DisplayProps & {
  restEndsAt: Date
  requiredRestHours: number
}) {
  const { t } = useTranslation()
  const warningColor = useThemeColor('warning')

  const restCountdown = useRestCountdown(
    restEndsAt,
    requiredRestHours,
    isActive,
    clockSampleKey
  )

  return (
    <>
      <TimerText colorClass="text-warning">
        {restCountdown.remainingFormatted}
      </TimerText>

      <View className="size-24 items-center justify-center">
        {isCurrent ? (
          <IdlePulse color={warningColor} active={isActive} />
        ) : null}
        <View className="border-warning/20 bg-warning/8 size-18 items-center justify-center rounded-full border">
          <SymbolView name="bolt.fill" size={28} tintColor={warningColor} />
        </View>
      </View>

      <Text className="text-warning text-base font-medium">
        {t('generatorStatus.resting')}
      </Text>

      <View className="w-full gap-1.5">
        <View className="bg-default h-2.5 overflow-hidden rounded-full">
          <SkiaProgressBar
            progress={restCountdown.progress}
            warningFraction={1}
            height={10}
            mode="resting"
          />
        </View>
        <View className="flex-row justify-between">
          <Text className="text-muted text-xs">
            {t('generator.remaining', {
              time: restCountdown.remainingFormatted
            })}
          </Text>
          <Text className="text-muted text-xs">
            {t('generator.required', {
              hours: formatHours(requiredRestHours, t)
            })}
          </Text>
        </View>
      </View>
    </>
  )
}

export function HeroCard({
  item,
  userId,
  isCurrent,
  isActive,
  clockSampleKey
}: HeroCardProps) {
  const { t } = useTranslation()
  const { run, isPending } = useSingleFlight()
  const [mutedColor, accentColor, dangerColor, warningColor] = useThemeColor([
    'muted',
    'accent',
    'danger',
    'warning'
  ])

  const {
    generator,
    statusInfo,
    nextMaintenance,
    canOperate,
    isMyActiveSession,
    lifetimeHours,
    assignedUserNames
  } = item

  const { status, openSession, restEndsAt, consecutiveRunHours } = statusInfo

  function maintenanceLabelText(info: NextMaintenanceCardInfo): string {
    if (info.urgency === 'overdue') return t('generator.overdue')
    return formatMaintenanceLabel(info, t)
  }

  const toggle = (mutation: () => Promise<MutationResult>) =>
    void run(async () => {
      if (await runMutation(mutation))
        await new Promise(resolve => setTimeout(resolve, TOGGLE_COOLDOWN_MS))
    })

  const handleStart = () => toggle(() => startSession(userId, generator.id))

  function handlePress() {
    if (isPending) return
    if (openSession) toggle(() => stopSession(userId, openSession.id))
    else if (status === 'resting') confirmRestingStart(handleStart)
    else handleStart()
  }

  const clock = { isCurrent, isActive, clockSampleKey }

  const maintenanceIconBg =
    nextMaintenance?.urgency === 'overdue'
      ? 'bg-danger/15'
      : nextMaintenance?.urgency === 'due_soon'
        ? 'bg-warning/15'
        : 'bg-default'

  const maintenanceIconColor =
    nextMaintenance?.urgency === 'overdue'
      ? dangerColor
      : nextMaintenance?.urgency === 'due_soon'
        ? warningColor
        : mutedColor

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="grow gap-4 p-5"
      contentInsetAdjustmentBehavior="never"
      alwaysBounceVertical={false}
      showsVerticalScrollIndicator={false}
    >
      <StatusHeader
        status={status}
        isMyActiveSession={isMyActiveSession}
        isCurrent={isCurrent}
      />

      {/* Generator identity */}
      <View className="gap-1">
        <Text className="text-foreground text-xl font-bold" numberOfLines={1}>
          {generator.model}
        </Text>
        {generator.description ? (
          <Text className="text-muted text-sm" numberOfLines={2}>
            {generator.description}
          </Text>
        ) : null}
      </View>

      <View
        testID={isCurrent ? 'home-start-stop-button' : undefined}
        className="grow"
      >
        <NativeTapOverlay
          onPress={handlePress}
          disabled={!canOperate}
          overlayLabel={
            status === 'running'
              ? t('generator.stopGenerator')
              : t('generator.startGenerator')
          }
          className="grow items-center justify-center active:opacity-80"
        >
          <View className="w-full items-center justify-center gap-5">
            {openSession ? (
              <RunningDisplay
                startedAt={openSession.startedAt}
                consecutiveRunHours={consecutiveRunHours}
                maxConsecutiveRunHours={generator.maxConsecutiveRunHours}
                runWarningThresholdPct={generator.runWarningThresholdPct}
                {...clock}
              />
            ) : restEndsAt ? (
              <RestingDisplay
                restEndsAt={restEndsAt}
                requiredRestHours={generator.requiredRestHours}
                {...clock}
              />
            ) : (
              <>
                <View className="size-40 items-center justify-center">
                  {isCurrent ? <IdlePulse active={isActive} /> : null}
                  <View className="border-accent/20 bg-accent/8 size-30 items-center justify-center rounded-full border">
                    <SymbolView
                      name="bolt.fill"
                      size={52}
                      tintColor={accentColor}
                    />
                  </View>
                </View>
                <Text className="text-accent text-base font-medium">
                  {t('generator.readyToRun')}
                </Text>
              </>
            )}
          </View>
        </NativeTapOverlay>
      </View>

      {/* Info rows */}
      <View className="bg-default/40 gap-px overflow-hidden rounded-2xl">
        <InfoRow icon="clock.fill" iconColor={mutedColor}>
          {t('generator.lifetimeHours', {
            hours: formatHours(lifetimeHours, t)
          })}
        </InfoRow>

        {nextMaintenance ? (
          <InfoRow
            icon="wrench.fill"
            iconBgClass={maintenanceIconBg}
            iconColor={maintenanceIconColor}
          >
            {nextMaintenance.taskName}
            {' · '}
            <Text className={maintenanceLabelColor(nextMaintenance.urgency)}>
              {maintenanceLabelText(nextMaintenance)}
            </Text>
          </InfoRow>
        ) : null}

        {assignedUserNames.length > 0 ? (
          <InfoRow icon="person.2.fill" iconColor={mutedColor}>
            {formatAssignedNames(assignedUserNames)}
          </InfoRow>
        ) : null}
      </View>
    </ScrollView>
  )
}
