import { ScrollView, Text, View } from 'react-native'

import { formatDate, useTranslation } from '@/lib/i18n'

const contactEmail = 'ua.nazar.palamarchuk.ua@gmail.com'

export default function PrivacyPolicyPage() {
  const { t, locale } = useTranslation()

  const sections = [
    {
      title: t('privacy.whatWeCollectTitle'),
      body: t('privacy.whatWeCollectBody')
    },
    {
      title: t('privacy.whatWeDoNotCollectTitle'),
      body: t('privacy.whatWeDoNotCollectBody')
    },
    { title: t('privacy.aiTitle'), body: t('privacy.aiBody') },
    {
      title: t('privacy.dataSharingTitle'),
      body: t('privacy.dataSharingBody')
    },
    {
      title: t('privacy.dataStorageTitle'),
      body: t('privacy.dataStorageBody')
    },
    {
      title: t('privacy.dataDeletionTitle'),
      body: t('privacy.dataDeletionBody', { email: contactEmail })
    },
    { title: t('privacy.childrenTitle'), body: t('privacy.childrenBody') },
    { title: t('privacy.changesTitle'), body: t('privacy.changesBody') },
    {
      title: t('privacy.contactTitle'),
      body: t('privacy.contactBody', { email: contactEmail })
    }
  ]

  return (
    <ScrollView
      className="bg-background flex-1"
      contentContainerClassName="px-6 py-6 web:py-16"
    >
      <View className="mx-auto w-full max-w-180 gap-8">
        <View className="gap-3">
          <Text className="text-foreground text-center text-4xl font-bold tracking-tight">
            {t('privacy.title')}
          </Text>
          <Text className="text-muted text-center text-lg">
            {t('privacy.subtitle')}
          </Text>
          <Text className="text-muted text-center text-sm">
            {t('privacy.effectiveDate', {
              date: formatDate(new Date(2026, 11, 24), 'PP', locale)
            })}
          </Text>
        </View>

        <View className="border-border bg-surface rounded-2xl border p-6">
          <Text className="text-foreground text-base leading-7">
            {t('privacy.intro')}
          </Text>
        </View>

        {sections.map((section, i) => (
          <View key={i} className="gap-2">
            <Text className="text-foreground px-1 text-xl font-semibold">
              {section.title}
            </Text>
            <View className="border-border bg-surface rounded-2xl border p-6">
              <Text className="text-foreground text-base leading-7">
                {section.body}
              </Text>
            </View>
          </View>
        ))}
      </View>
    </ScrollView>
  )
}
