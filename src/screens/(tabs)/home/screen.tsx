import { Host, Button as SwiftButton } from '@expo/ui/swift-ui'
import { labelStyle } from '@expo/ui/swift-ui/modifiers'
import { Stack, useLocalSearchParams, useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { EmptyState } from '@/components/empty-state'
import { NoOrganizationsState } from '@/components/navigation/no-organizations-state'
import { impactLight } from '@/lib/haptics'
import { useTranslation } from '@/lib/i18n'
import { storage } from '@/lib/storage'

import { GeneratorCarousel } from './components/generator-carousel'
import { useHomeData } from './lib/use-home-data'
import { useHomeReadiness } from './lib/use-home-readiness'

const LAST_GENERATOR_KEY = 'last-home-generator'

export default function HomeScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const { generator: generatorParam } = useLocalSearchParams<{
    generator?: string
  }>()
  const { userId, userOrgs, selectedOrgId, isOrgsLoading, admin, items } =
    useHomeData()

  // Signal app readiness once data has settled so the splash overlay can fade out.
  const dataReady = useHomeReadiness({
    hasUserId: !!userId,
    hasGenerators: items.length > 0,
    isOrgsLoading,
    hasUserOrgs: userOrgs.length > 0,
    hasSelectedOrg: !!selectedOrgId
  })

  const [selected, setSelected] = useState({
    param: generatorParam,
    id: generatorParam ?? storage.getString(LAST_GENERATOR_KEY)
  })
  if (generatorParam !== selected.param)
    setSelected({ param: generatorParam, id: generatorParam ?? selected.id })
  else if (
    items.length > 0 &&
    !items.some(item => item.generator.id === selected.id)
  ) {
    // Pin what the carousel shows, or a generator that sorts before it later
    // would take its place under the user's finger. The last one swiped to
    // comes first, so switching organizations and back returns to it.
    const storedId = storage.getString(LAST_GENERATOR_KEY)
    const shown = items.find(item => item.generator.id === storedId) ?? items[0]
    setSelected({ param: generatorParam, id: shown.generator.id })
  }

  function handleSelect(generatorId: string) {
    setSelected({ param: generatorParam, id: generatorId })
    storage.set(LAST_GENERATOR_KEY, generatorId)
    impactLight()
  }

  // Don't render content until data is settled — splash overlay covers this
  if (!dataReady) return null

  if (userOrgs.length === 0)
    return (
      <View testID="home-screen" className="flex-1">
        <Stack.Screen
          options={{
            title: t('tabs.home'),
            headerTitle: undefined,
            headerLargeTitleEnabled: false,
            headerRight: undefined
          }}
        />
        <NoOrganizationsState />
      </View>
    )

  if (items.length > 0)
    return (
      <GeneratorCarousel
        key={[selected.param, ...items.map(i => i.generator.id)].join()}
        items={items}
        initialGeneratorId={selected.id}
        onSelect={handleSelect}
        userId={userId}
        admin={admin}
      />
    )

  return (
    <View
      testID="home-screen"
      className="bg-background flex-1 items-center justify-center px-5 pb-10"
    >
      <Stack.Screen
        options={{
          title: t('tabs.home'),
          headerTitle: undefined,
          headerLargeTitleEnabled: false,
          headerRight: admin
            ? () => (
                <Host matchContents>
                  <SwiftButton
                    testID="home-add-generator"
                    label={t('home.add')}
                    systemImage="plus"
                    modifiers={[labelStyle('iconOnly')]}
                    onPress={() => router.push('/generator/create')}
                  />
                </Host>
              )
            : undefined
        }}
      />
      <EmptyState
        testID="home-empty"
        icon="bolt.slash"
        title={t('home.noGenerators')}
        description={
          admin ? t('home.noGeneratorsAdminDesc') : t('home.noGeneratorsDesc')
        }
        actionLabel={admin ? t('home.addGenerator') : undefined}
        onAction={admin ? () => router.push('/generator/create') : undefined}
      />
    </View>
  )
}
