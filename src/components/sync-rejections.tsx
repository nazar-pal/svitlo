import { isSameDay } from 'date-fns'
import { SymbolView } from 'expo-symbols'
import { Button, Dialog, useThemeColor, useToast } from 'heroui-native'
import { useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'

import { BlurDialogOverlay } from '@/components/blur-dialog-overlay'
import {
  PARAM_FREE_MUTATION_ERROR_CODES,
  type MutationError
} from '@/data/shared/errors'
import { formatDate, useTranslation } from '@/lib/i18n'
import { translateMutationError } from '@/lib/i18n/translate-mutation-error'
import type { SyncRejectionEntry } from '@/lib/powersync/sync-outbox'
import {
  useSyncOutbox,
  useSyncRejections
} from '@/lib/powersync/sync-outbox-context'

const itemLabelKeys = {
  organizations: 'sync.rejectedItemOrganization',
  organization_members: 'sync.rejectedItemMembership',
  invitations: 'sync.rejectedItemInvitation',
  generators: 'sync.rejectedItemGenerator',
  generator_user_assignments: 'sync.rejectedItemAssignment',
  generator_sessions: 'sync.rejectedItemRun',
  maintenance_templates: 'sync.rejectedItemMaintenanceTask',
  maintenance_records: 'sync.rejectedItemMaintenanceRecord',
  user: 'sync.rejectedItemProfile'
} as const

const opLabelKeys = {
  insert: 'sync.rejectedOpInsert',
  update: 'sync.rejectedOpUpdate',
  delete: 'sync.rejectedOpDelete'
} as const

const isKnownTable = (table: string): table is keyof typeof itemLabelKeys =>
  table in itemLabelKeys

// Server reasons are either mutation codes or developer text (Postgres and Zod
// messages), and only the codes are fit to show.
const isMutationError = (error: { code: string }): error is MutationError =>
  error.code in PARAM_FREE_MUTATION_ERROR_CODES

export function SyncRejections() {
  const { t } = useTranslation()
  const { toast } = useToast()
  const outbox = useSyncOutbox()
  const rejections = useSyncRejections()
  const warningColor = useThemeColor('warning')
  const [isOpen, setIsOpen] = useState(false)

  const summary = t('sync.changesNotSynced', { count: rejections.length })

  // Announce new rejections right away: this list sits in the drawer, which
  // is usually closed when the server answers.
  // Not by their number: a second refusal for the same item replaces the first.
  const latest = rejections.at(-1)?.timestamp ?? 0
  const announced = useRef(latest)
  useEffect(() => {
    if (latest > announced.current)
      toast.show({
        variant: 'warning',
        label: summary,
        actionLabel: t('sync.details'),
        onActionPress: ({ hide }) => {
          hide()
          setIsOpen(true)
        }
      })
    announced.current = latest
  }, [latest, summary, t, toast])

  if (rejections.length === 0) return null

  function handleClear() {
    setIsOpen(false)
    outbox.clear()
  }

  return (
    <>
      <Pressable
        testID="sync-rejections"
        accessibilityRole="button"
        className="flex-row items-center gap-1.5"
        hitSlop={8}
        onPress={() => setIsOpen(true)}
      >
        <SymbolView
          name="exclamationmark.triangle.fill"
          size={12}
          tintColor={warningColor}
        />
        <Text className="text-warning text-xs underline">{summary}</Text>
      </Pressable>

      <Dialog isOpen={isOpen} onOpenChange={setIsOpen}>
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
                <Dialog.Title>{t('sync.rejectedTitle')}</Dialog.Title>
                <Dialog.Description>
                  {t('sync.rejectedDesc')}
                </Dialog.Description>
              </View>

              <ScrollView
                className="max-h-80"
                contentContainerClassName="gap-4"
              >
                {[...rejections].reverse().map(entry => (
                  <RejectionItem
                    key={`${entry.table}:${entry.op}:${entry.id}`}
                    entry={entry}
                  />
                ))}
              </ScrollView>

              <View className="flex-row justify-end">
                <Button size="sm" onPress={handleClear}>
                  {t('sync.clearRejected')}
                </Button>
              </View>
            </View>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>
    </>
  )
}

function RejectionItem({ entry }: { entry: SyncRejectionEntry }) {
  const { t } = useTranslation()
  const dateTimeFormat = t('formats.dateTimeShort')

  const itemLabel = t(
    isKnownTable(entry.table)
      ? itemLabelKeys[entry.table]
      : 'sync.rejectedItemOther'
  )
  const error = { code: entry.reason }
  const reason = isMutationError(error)
    ? translateMutationError(error)
    : t('sync.rejectedReasonUnknown')

  return (
    <View className="gap-0.5">
      <Text className="text-foreground text-sm font-medium">
        {entry.item ? `${itemLabel}: ${entry.item}` : itemLabel}
      </Text>
      {entry.occurredAt ? (
        <Text className="text-foreground text-sm">
          {formatPeriod(entry.occurredAt, entry.endedAt, dateTimeFormat)}
        </Text>
      ) : null}
      <Text className="text-foreground text-sm">{reason}</Text>
      <Text className="text-muted text-xs">
        {t(opLabelKeys[entry.op])} ·{' '}
        {formatDate(entry.timestamp, dateTimeFormat)}
      </Text>
    </View>
  )
}

function formatPeriod(
  start: number,
  end: number | undefined,
  dateTimeFormat: string
) {
  const startText = formatDate(start, dateTimeFormat)
  if (!end) return startText
  const endFormat = isSameDay(start, end) ? 'HH:mm' : dateTimeFormat
  return `${startText} \u2013 ${formatDate(end, endFormat)}`
}
