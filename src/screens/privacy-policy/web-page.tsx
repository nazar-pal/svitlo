import { WebPageHead } from '@/components/web-page-head'
import { useTranslation } from '@/lib/i18n'

import PrivacyPolicyPage from './screen'

export default function PrivacyPolicyWebPage() {
  const { t } = useTranslation()

  return (
    <>
      <WebPageHead
        path="/privacy-policy"
        title={`${t('privacy.title')} \u2014 Svitlo`}
        description={t('privacy.metaDescription')}
      />
      <PrivacyPolicyPage />
    </>
  )
}
