import { DatePicker, Host } from '@expo/ui/swift-ui'
import { max } from 'date-fns'
import { Card } from 'heroui-native'
import { useState } from 'react'
import { Text } from 'react-native'

import { useTranslation } from '@/lib/i18n'
import { ValueFormField } from '@/components/form/form-field'
import { FormScreen } from '@/components/form/form-screen'
import { logManualSession } from '@/data/client/mutations'
import { getGenerator } from '@/data/client/queries'
import { useAuthedParams } from '@/lib/hooks/use-authed-params'
import { useSheetForm } from '@/lib/hooks/forms'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'

export default function LogSessionScreen() {
  const ctx = useAuthedParams(['id'])
  if (!ctx) return null
  return <LogSessionForm userId={ctx.userId} generatorId={ctx.params.id} />
}

function LogSessionForm({
  userId,
  generatorId
}: {
  userId: string
  generatorId: string
}) {
  const { t } = useTranslation()

  const { data: generatorData } = useDrizzleQuery(getGenerator(generatorId))
  const generator = generatorData[0]

  const [initialRange] = useState(() => {
    const now = new Date()
    return {
      startedAt: new Date(now.getTime() - 60 * 60 * 1000),
      stoppedAt: now
    }
  })

  const { submit, formError, isSubmitting, bind } = useSheetForm({
    initial: initialRange,
    build: values => {
      if (values.stoppedAt.getTime() <= values.startedAt.getTime())
        return { ok: false, formError: t('validation.endBeforeStart') }
      return {
        ok: true,
        data: {
          generatorId,
          startedAt: values.startedAt.toISOString(),
          stoppedAt: values.stoppedAt.toISOString()
        }
      }
    },
    mutate: input => logManualSession(userId, input)
  })

  const startedAtBinding = bind.value('startedAt')
  const stoppedAtBinding = bind.value('stoppedAt')

  return (
    <FormScreen
      variant="scroll"
      onSubmit={submit}
      isSubmitting={isSubmitting}
      formError={formError}
    >
      <Text className="text-muted text-[15px] leading-5.5">
        {t('generator.logSessionDesc')}
      </Text>

      <Card>
        <Card.Body>
          <Card.Title>{generator?.title ?? t('common.loading')}</Card.Title>
          <Card.Description>{generator?.model ?? ''}</Card.Description>
        </Card.Body>
      </Card>

      <ValueFormField
        binding={startedAtBinding}
        label={t('generator.startTime')}
      >
        {b => (
          <Host matchContents>
            <DatePicker
              selection={b.value}
              onDateChange={b.onChange}
              displayedComponents={['date', 'hourAndMinute']}
              range={{ end: stoppedAtBinding.value }}
            />
          </Host>
        )}
      </ValueFormField>

      <ValueFormField binding={stoppedAtBinding} label={t('generator.endTime')}>
        {b => (
          <Host matchContents>
            <DatePicker
              selection={b.value}
              onDateChange={b.onChange}
              displayedComponents={['date', 'hourAndMinute']}
              range={{
                start: startedAtBinding.value,
                // SwiftUI crashes on a range that ends before it starts,
                // which happens when the clock moves back mid-edit.
                end: max([startedAtBinding.value, new Date()])
              }}
            />
          </Host>
        )}
      </ValueFormField>
    </FormScreen>
  )
}
