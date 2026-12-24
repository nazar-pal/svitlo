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
    color: 'danger' as const,
    textClass: 'text-danger' as const
  },
  syncingChanges: {
    labelKey: 'sync.syncingChanges' as const,
    icon: null,
    color: 'muted' as const,
    textClass: 'text-muted' as const
  },
  sessionExpired: {
    labelKey: 'sync.sessionExpired' as const,
    icon: 'exclamationmark.arrow.circlepath' as const,
    color: 'warning' as const,
    textClass: 'text-warning' as const
  },
  offline: {
    labelKey: 'sync.offline' as const,
    icon: 'wifi.slash' as const,
    color: 'muted' as const,
    textClass: 'text-muted' as const
  },
  connecting: {
    labelKey: 'sync.connecting' as const,
    icon: null,
    color: 'muted' as const,
    textClass: 'text-muted' as const
  },
  allSynced: {
    labelKey: 'sync.allSynced' as const,
    icon: 'checkmark.icloud.fill' as const,
    color: 'muted' as const,
    textClass: 'text-muted' as const
  }
} satisfies Record<
  SyncStateKey,
  { labelKey: string; icon: string | null; color: string; textClass: string }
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
    textClass: display.textClass,
    loading
  }
}

export function SyncStatusIndicator() {
  const { label, icon, color, textClass, loading } = useSyncState()
  const iconColor = useThemeColor(color)

  return (
    <View className="items-center gap-1.5">
      <View className="flex-row items-center gap-1.5">
        {loading ? (
          <Spinner size="sm" />
        ) : icon ? (
          <SymbolView name={icon} size={12} tintColor={iconColor} />
        ) : null}
        <Text className={`text-xs ${textClass}`}>{label}</Text>
      </View>
      <SyncRejections />
    </View>
  )
}
