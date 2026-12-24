import {
  Host,
  Button as SwiftButton,
  Divider as SwiftDivider,
  Menu as SwiftMenu
} from '@expo/ui/swift-ui'
import { labelStyle } from '@expo/ui/swift-ui/modifiers'
import { useRouter } from 'expo-router'

import type { Generator } from '@/data/client/db-schema'
import { confirmDeleteGenerator } from '@/lib/alerts'
import { useTranslation } from '@/lib/i18n'

interface HomeActionsMenuProps {
  userId: string
  admin: boolean
  generator: Generator
}

export function HomeActionsMenu({
  userId,
  admin,
  generator
}: HomeActionsMenuProps) {
  const { t } = useTranslation()
  const router = useRouter()

  return (
    <Host matchContents>
      <SwiftMenu
        testID="home-actions-menu"
        label={t('common.actions')}
        systemImage="ellipsis.circle"
        modifiers={[labelStyle('iconOnly')]}
      >
        <SwiftButton
          testID="home-action-log-run"
          label={t('screens.logPastRun')}
          systemImage="clock.arrow.circlepath"
          onPress={() => router.push(`/generator/${generator.id}/log-session`)}
        />
        <SwiftButton
          testID="home-action-activity"
          label={t('tabs.activity')}
          systemImage="list.bullet"
          onPress={() => router.push(`/generator/${generator.id}/activity`)}
        />
        {admin ? (
          <>
            <SwiftButton
              testID="home-action-add"
              label={t('home.addGenerator')}
              systemImage="plus"
              onPress={() => router.push('/generator/create')}
            />
            <SwiftButton
              testID="home-action-settings"
              label={t('generator.settings')}
              systemImage="gearshape"
              onPress={() => router.push(`/generator/${generator.id}/settings`)}
            />
            <SwiftButton
              testID="home-action-maintenance"
              label={t('tabs.maintenance')}
              systemImage="wrench.and.screwdriver"
              onPress={() =>
                router.push(`/generator/${generator.id}/maintenance`)
              }
            />
            <SwiftDivider />
            <SwiftButton
              testID="home-action-delete"
              label={t('generator.deleteGenerator')}
              systemImage="trash"
              role="destructive"
              onPress={() =>
                confirmDeleteGenerator(userId, generator.id, generator.title)
              }
            />
          </>
        ) : null}
      </SwiftMenu>
    </Host>
  )
}
