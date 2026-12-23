import { useStatus } from '@powersync/react-native'
import { useNetworkState } from 'expo-network'
import { SymbolView } from 'expo-symbols'
import { Spinner, useThemeColor } from 'heroui-native'
import { Text, View } from 'react-native'

import { useAuthSession } from '@/lib/auth/session'
import { useTranslation } from '@/lib/i18n'
import { usePendingChangesCount } from '@/lib/powersync/use-pending-changes-count'

import { type SyncStateKey, deriveSyncState } from './derive-sync-state'
import { SyncRejections } from './sync-rejections'

const stateDisplay = {
  syncError: {
    labelKey: 'sync.syncError' as const,
    icon: 'exclamationmark.triangle.fill' as const,
    color: 'text-danger' as const
  },
  syncingChanges: {
    labelKey: 'sync.syncingChanges' as const,
    icon: null,
    color: 'text-muted' as const
  },
  sessionExpired: {
    labelKey: 'sync.sessionExpired' as const,
    icon: 'exclamationmark.arrow.circlepath' as const,
    color: 'text-warning' as const
  },
  offline: {
    labelKey: 'sync.offline' as const,
    icon: 'wifi.slash' as const,
    color: 'text-muted' as const
  },
  connecting: {
    labelKey: 'sync.connecting' as const,
    icon: null,
    color: 'text-muted' as const
  },
  allSynced: {
    labelKey: 'sync.allSynced' as const,
    icon: 'checkmark.icloud.fill' as const,
    color: 'text-muted' as const
  }
} satisfies Record<
  SyncStateKey,
  { labelKey: string; icon: string | null; color: string }
>

function useSyncState() {
  const { t } = useTranslation()
  const status = useStatus()
  const { status: sessionStatus } = useAuthSession()
  const network = useNetworkState()
  const pendingChanges = usePendingChangesCount()

  const { key, loading } = deriveSyncState({
    isOnline:
      network.isConnected !== false && network.isInternetReachable !== false,
    connected: status.connected,
    connecting: status.connecting,
    uploading: status.uploading,
    pendingChanges,
    uploadError: status.uploadError ?? null,
    downloadError: status.downloadError ?? null,
    sessionStatus
  })

  const display = stateDisplay[key]

  return {
    label: t(display.labelKey),
    icon: display.icon,
    color: display.color,
    loading
  }
}

export function SyncStatusIndicator() {
  const { label, icon, color, loading } = useSyncState()
  const [mutedColor, warningColor, dangerColor] = useThemeColor([
    'muted',
    'warning',
    'danger'
  ])

  const iconTint =
    color === 'text-warning'
      ? warningColor
      : color === 'text-danger'
        ? dangerColor
        : mutedColor

  return (
    <View className="items-center gap-1.5">
      <View className="flex-row items-center gap-1.5">
        {loading ? (
          <Spinner size="sm" />
        ) : icon ? (
          <SymbolView name={icon} size={12} tintColor={iconTint} />
        ) : null}
        <Text className={`text-xs ${color}`}>{label}</Text>
      </View>
      <SyncRejections />
    </View>
  )
}
