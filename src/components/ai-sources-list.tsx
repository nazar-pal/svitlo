import { Alert, Linking, Pressable, Text, View } from 'react-native'

import { sanitizeSources } from '@/data/shared/maintenance-suggestion'
import { useTranslation } from '@/lib/i18n'

interface AiSourcesListProps {
  sources: string[]
}

export function AiSourcesList({ sources }: AiSourcesListProps) {
  const { t } = useTranslation()
  const links = sanitizeSources(sources).map(source => new URL(source))

  if (links.length === 0) return null

  return (
    <View className="gap-1">
      <Text className="text-muted text-xs font-medium uppercase">
        {t('aiSuggestions.sources')}
      </Text>
      {links.map(({ href, hostname, pathname }) => (
        <Pressable
          key={href}
          accessibilityRole="link"
          onPress={() =>
            Linking.openURL(href).catch(() =>
              Alert.alert(t('common.error'), t('aiSuggestions.cannotOpenLink'))
            )
          }
          className="active:opacity-70"
        >
          <Text className="text-accent text-xs" numberOfLines={1}>
            {hostname}
            {pathname === '/' ? '' : pathname}
          </Text>
        </Pressable>
      ))}
    </View>
  )
}
