import { useRouter } from 'expo-router'
import { Button } from 'heroui-native'
import { View } from 'react-native'

import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form/form-field'
import { FormScreen } from '@/components/form/form-screen'
import {
  assignUserToGenerator,
  unassignUserFromGenerator,
  updateGenerator
} from '@/data/client/mutations'
import type { Generator } from '@/data/client/db-schema'
import {
  getAllUsers,
  getGenerator,
  getGeneratorAssignments,
  getOrgMembers
} from '@/data/client/queries'
import { updateGeneratorSchema } from '@/data/shared/validation'
import {
  confirmDeleteGenerator,
  confirmDestructive,
  runMutation
} from '@/lib/alerts'
import { useAuthedEntity } from '@/lib/hooks/use-authed-entity'
import { useSheetForm, validateWithZod } from '@/lib/hooks/forms'
import { useDrizzleQuery } from '@/lib/hooks/use-drizzle-query'
import { getUserName } from '@/lib/utils/get-user-name'
import { parseDecimal } from '@/lib/utils/parse-decimal'

import { useTranslation } from '@/lib/i18n'
import { AssignedMembersSection } from '@/components/assigned-members-section'

export default function GeneratorSettingsScreen() {
  const loaded = useAuthedEntity(['id'], params => getGenerator(params.id))
  if (!loaded) return null
  return <SettingsForm userId={loaded.userId} generator={loaded.entity} />
}

interface SettingsFormProps {
  userId: string
  generator: Generator
}

function SettingsForm({ userId, generator }: SettingsFormProps) {
  const { t } = useTranslation()
  const router = useRouter()
  const generatorId = generator.id

  const { data: assignments } = useDrizzleQuery(
    getGeneratorAssignments(generatorId)
  )
  const { data: users } = useDrizzleQuery(getAllUsers())
  const { data: orgMembers } = useDrizzleQuery(
    getOrgMembers(generator.organizationId)
  )

  const { submit, formError, isSubmitting, bind, liftDiscardGuard } =
    useSheetForm({
      initial: {
        title: generator.title,
        model: generator.model,
        description: generator.description ?? '',
        maxConsecutiveRunHours: String(generator.maxConsecutiveRunHours),
        requiredRestHours: String(generator.requiredRestHours),
        runWarningThresholdPct: String(generator.runWarningThresholdPct)
      },
      shortCircuit: state => !state.isDirty,
      build: values =>
        validateWithZod(updateGeneratorSchema, {
          title: values.title,
          model: values.model,
          description: values.description || null,
          maxConsecutiveRunHours:
            parseDecimal(values.maxConsecutiveRunHours) ?? NaN,
          requiredRestHours: parseDecimal(values.requiredRestHours) ?? NaN,
          runWarningThresholdPct: Number(values.runWarningThresholdPct)
        }),
      mutate: input => updateGenerator(userId, generatorId, input)
    })

  const assignedUserIds = new Set(assignments.map(a => a.userId))
  const unassignedMembers = orgMembers.filter(
    m => !assignedUserIds.has(m.userId)
  )

  const resolveUserName = (uid: string) => getUserName(users, uid)

  function handleDelete() {
    confirmDeleteGenerator(userId, generatorId, generator.title, () => {
      liftDiscardGuard()
      router.dismissAll()
    })
  }

  async function handleAssign(targetUserId: string) {
    await runMutation(() =>
      assignUserToGenerator(userId, generatorId, targetUserId)
    )
  }

  function handleUnassign(targetUserId: string) {
    confirmDestructive(
      t('generator.unassign'),
      t('generator.unassignConfirm'),
      {
        confirmLabel: t('common.remove'),
        mutation: () =>
          unassignUserFromGenerator(userId, generatorId, targetUserId)
      }
    )
  }

  const titleBinding = bind.text('title')
  const modelBinding = bind.text('model')
  const descriptionBinding = bind.text('description')
  const maxRunBinding = bind.text('maxConsecutiveRunHours')
  const restBinding = bind.text('requiredRestHours')
  const warnBinding = bind.text('runWarningThresholdPct')

  return (
    <FormScreen
      onSubmit={submit}
      isSubmitting={isSubmitting}
      variant="long-form"
    >
      <View className="gap-5">
        <FormField
          binding={titleBinding}
          label={t('generator.title')}
          testID="gen-settings-title-input"
          placeholder={t('generator.generatorTitle')}
        />

        <FormField
          binding={modelBinding}
          label={t('generator.model')}
          placeholder={t('generator.generatorModel')}
        />

        <FormField
          binding={descriptionBinding}
          label={t('generator.description')}
          description={t('common.optional')}
          placeholder={t('generator.descriptionPlaceholder')}
          multiline
        />

        <View className="flex-row gap-3">
          <View className="flex-1">
            <FormField
              binding={maxRunBinding}
              label={t('generator.maxRunHours')}
              placeholder="8"
              keyboardType="decimal-pad"
            />
          </View>
          <View className="flex-1">
            <FormField
              binding={restBinding}
              label={t('generator.restHours')}
              placeholder="4"
              keyboardType="decimal-pad"
            />
          </View>
        </View>

        <FormField
          binding={warnBinding}
          label={t('generator.warningThresholdPct')}
          description={t('generator.warningThresholdDesc')}
          placeholder="80"
          keyboardType="number-pad"
        />
      </View>

      <AssignedMembersSection
        assignments={assignments}
        unassignedMembers={unassignedMembers}
        getUserName={resolveUserName}
        onAssign={handleAssign}
        onUnassign={handleUnassign}
      />

      <FormError message={formError} />

      <Button
        testID="gen-settings-delete"
        variant="danger"
        size="lg"
        onPress={handleDelete}
      >
        {t('generator.deleteGenerator')}
      </Button>
    </FormScreen>
  )
}
