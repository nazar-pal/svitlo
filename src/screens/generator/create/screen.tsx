import { Host, Button as SwiftButton } from '@expo/ui/swift-ui'
import { labelStyle } from '@expo/ui/swift-ui/modifiers'
import { Stack, useRouter } from 'expo-router'
import { Alert, Button, Card, PressableFeedback } from 'heroui-native'
import { useState } from 'react'
import { Alert as RNAlert, Text, View } from 'react-native'

import { useTranslation } from '@/lib/i18n'
import { AiLoader } from '@/components/ai-loader'
import { AiSourcesList } from '@/components/ai-sources-list'
import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form/form-field'
import { FormKeyboardToolbar } from '@/components/form/form-keyboard-toolbar'
import { HeaderSubmitButton } from '@/components/navigation/header-submit-button'
import { ModalCloseButton } from '@/components/navigation/modal-close-button'
import { SuggestionCard } from '@/components/suggestion-card'
import type { EditableItem } from '@/components/suggestion-card'
import { KeyboardAwareScrollView } from '@/components/uniwind'
import { createGeneratorWithMaintenance } from '@/data/client/mutations'
import { insertGeneratorSchema } from '@/data/shared/validation'
import { confirmDestructive } from '@/lib/alerts'
import { useSheetForm, validateWithZod } from '@/lib/hooks/forms'
import type { TextBinding } from '@/lib/hooks/forms/bind-field'
import { useSelectedOrg } from '@/lib/organization/use-selected-org'
import { useUserOrgs } from '@/lib/organization/use-user-orgs'
import { useLocalUserId } from '@/lib/powersync'
import { parseDecimal } from '@/lib/utils/parse-decimal'

import {
  type AIFailure,
  type AIPlanInfo,
  useAISuggestions
} from './lib/use-ai-suggestions'

type Step = 'basics' | 'details'

const DEFAULT_LIMITS = {
  maxConsecutiveRunHours: '8',
  requiredRestHours: '4',
  runWarningThresholdPct: '80'
}

export default function CreateGeneratorScreen() {
  const { t, locale } = useTranslation()
  const router = useRouter()
  const userId = useLocalUserId()
  const { selectedOrgId } = useSelectedOrg()
  const { isOrgsLoading } = useUserOrgs()
  const [organizationId, setOrganizationId] = useState<string | null>(null)
  const [step, setStep] = useState<Step>('basics')
  const [planKeptForModel, setPlanKeptForModel] = useState<string | null>(null)

  // Keep the organization the sheet was opened for. A sync can change the
  // selection, and the generator would then go to another organization.
  if (organizationId === null && selectedOrgId !== null && !isOrgsLoading)
    setOrganizationId(selectedOrgId)

  const ai = useAISuggestions({ userId, locale })

  const { form, submit, formError, clearFormError, isSubmitting, bind } =
    useSheetForm({
      initial: {
        title: '',
        model: '',
        description: '',
        ...DEFAULT_LIMITS
      },
      build: values => {
        if (!userId) return null
        if (!organizationId)
          return { ok: false, formError: t('errors.organizationNotFound') }
        const tasks = ai.validateTasks()
        const validated = validateWithZod(insertGeneratorSchema, {
          organizationId,
          title: values.title,
          model: values.model,
          description: values.description || undefined,
          maxConsecutiveRunHours: parseDecimal(values.maxConsecutiveRunHours),
          requiredRestHours: parseDecimal(values.requiredRestHours),
          runWarningThresholdPct: parseDecimal(values.runWarningThresholdPct)
        })
        if (!validated.ok) {
          // Task cards can push the marked limits out of view.
          if (ai.view.kind === 'editing' && ai.view.items.length > 0)
            RNAlert.alert(
              t('generator.checkLimits'),
              t('generator.checkLimitsDesc')
            )
          return validated
        }
        if (!tasks) return { ok: false, formError: t('generator.checkTasks') }
        return { ok: true, data: { generatorInput: validated.data, tasks } }
      },
      mutate: ({ generatorInput, tasks }) =>
        createGeneratorWithMaintenance(userId, generatorInput, tasks)
    })

  async function startAI() {
    const recommendations = await ai.start({
      model: form.values.model,
      description: form.values.description
    })
    if (recommendations?.maxConsecutiveRunHours != null)
      form.set('maxConsecutiveRunHours', recommendations.maxConsecutiveRunHours)
    if (recommendations?.requiredRestHours != null)
      form.set('requiredRestHours', recommendations.requiredRestHours)
  }

  function signInAgain() {
    ai.reset()
    router.push('/(protected)/re-auth')
  }

  function startOver() {
    ai.reset()
    setPlanKeptForModel(null)
    form.patch(DEFAULT_LIMITS)
    form.setFieldErrors({})
    clearFormError()
  }

  function handleNext() {
    const errors: Record<string, string> = {}
    if (!form.values.title.trim()) errors.title = t('generator.titleRequired')
    if (!form.values.model.trim()) errors.model = t('generator.modelRequired')
    if (Object.keys(errors).length > 0) {
      form.setFieldErrors(errors)
      return
    }
    setStep('details')

    if (ai.view.kind !== 'editing' || !ai.view.ai) return
    const plannedModel = ai.view.ai.model
    const model = form.values.model.trim()
    if (model === plannedModel.trim() || model === planKeptForModel) return
    RNAlert.alert(
      t('generator.modelChanged'),
      t('generator.modelChangedDesc', { model: plannedModel }),
      [
        {
          text: t('generator.keepPlan'),
          style: 'cancel',
          onPress: () => setPlanKeptForModel(model)
        },
        {
          text: t('generator.startOver'),
          style: 'destructive',
          onPress: startOver
        }
      ]
    )
  }

  function handleBack() {
    if (ai.view.kind === 'loading') ai.reset()
    setStep('basics')
  }

  function confirmStartOver() {
    confirmDestructive(
      t('generator.startOver'),
      t('generator.startOverConfirm'),
      { confirmLabel: t('generator.startOver'), onConfirm: startOver }
    )
  }

  const titleBinding = bind.text('title')
  const modelBinding = bind.text('model')
  const descriptionBinding = bind.text('description')
  const maxRunBinding = bind.text('maxConsecutiveRunHours')
  const restBinding = bind.text('requiredRestHours')
  const warnBinding = bind.text('runWarningThresholdPct')

  function renderBody() {
    const view = ai.view
    switch (view.kind) {
      case 'choose':
        return (
          <ChooseBlock
            lastFailure={view.lastFailure}
            onAI={() => void startAI()}
            onManual={ai.startManual}
            onSignIn={signInAgain}
          />
        )
      case 'loading':
        return (
          <AiLoader
            label={t('generator.researching', { model: form.values.model })}
            onCancel={ai.reset}
          />
        )
      case 'editing':
        return (
          <EditingBlock
            items={view.items}
            itemErrors={ai.itemErrors}
            ai={view.ai}
            maxRunBinding={maxRunBinding}
            restBinding={restBinding}
            warnBinding={warnBinding}
            onAddItem={ai.addEmptyItem}
            onUpdateItem={ai.updateItem}
            onStartOver={confirmStartOver}
            formError={formError}
          />
        )
      default:
        throw new Error(
          `Unhandled AI view: ${JSON.stringify(view satisfies never)}`
        )
    }
  }

  if (step === 'basics')
    return (
      <>
        <Stack.Screen
          options={{
            title: t('generator.newGenerator'),
            // Options merge, so step 2's back button would stay otherwise.
            headerLeft: () => <ModalCloseButton />,
            headerRight: () => (
              <HeaderSubmitButton
                label={t('generator.next')}
                systemImage="arrow.right"
                onPress={handleNext}
              />
            )
          }}
        />
        <KeyboardAwareScrollView
          className="bg-background flex-1"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerClassName="px-5 pt-6 pb-6"
          keyboardShouldPersistTaps="handled"
          bottomOffset={16}
          extraKeyboardSpace={42}
        >
          <View className="mx-auto w-full max-w-150 gap-7">
            <Text className="text-muted text-[15px] leading-5.5">
              {t('generator.addDesc')}
            </Text>

            <View className="gap-5">
              <FormField
                binding={titleBinding}
                label={t('generator.title')}
                testID="create-gen-title-input"
                placeholder={t('generator.titlePlaceholder')}
                autoFocus
              />

              <FormField
                binding={modelBinding}
                label={t('generator.model')}
                testID="create-gen-model-input"
                placeholder={t('generator.modelPlaceholder')}
              />

              <FormField
                binding={descriptionBinding}
                label={t('generator.description')}
                description={t('common.optional')}
                placeholder={t('generator.descriptionPlaceholder')}
                multiline
              />
            </View>
          </View>
        </KeyboardAwareScrollView>
        <FormKeyboardToolbar />
      </>
    )

  // Step 2: Details
  return (
    <>
      <Stack.Screen
        options={{
          title: t('generator.generatorDetails'),
          headerLeft: () => (
            <Host matchContents>
              <SwiftButton
                label={t('generator.back')}
                systemImage="chevron.left"
                onPress={handleBack}
                modifiers={[labelStyle('iconOnly')]}
              />
            </Host>
          ),
          headerRight: () => (
            <HeaderSubmitButton
              onPress={submit}
              isDisabled={ai.view.kind !== 'editing' || isSubmitting}
            />
          )
        }}
      />
      <KeyboardAwareScrollView
        className="bg-background flex-1"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="px-5 pt-6 pb-6"
        keyboardShouldPersistTaps="handled"
        bottomOffset={16}
        extraKeyboardSpace={42}
      >
        <View className="mx-auto w-full max-w-150 gap-7">
          <Text className="text-muted text-[15px] leading-5.5">
            {t('generator.configureDesc', { model: form.values.model })}
          </Text>

          {renderBody()}
        </View>
      </KeyboardAwareScrollView>
      <FormKeyboardToolbar />
    </>
  )
}

const FAILURE_HINTS = {
  offline: 'generator.aiOfflineRetry',
  timeout: 'generator.aiErrorRetry',
  unavailable: 'generator.aiErrorRetry',
  'signed-out': 'aiSuggestions.signedOut',
  'limit-reached': 'aiSuggestions.limitReached'
} as const satisfies Record<AIFailure, string>

function ChooseBlock({
  lastFailure,
  onAI,
  onManual,
  onSignIn
}: {
  lastFailure: AIFailure | null
  onAI: () => void
  onManual: () => void
  onSignIn: () => void
}) {
  const { t } = useTranslation()
  return (
    <View className="gap-3">
      {lastFailure !== null ? (
        <Alert status={lastFailure === 'offline' ? 'warning' : 'danger'}>
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t(FAILURE_HINTS[lastFailure])}
            </Alert.Description>
          </Alert.Content>
          {lastFailure === 'signed-out' ? (
            <Button size="sm" onPress={onSignIn}>
              {t('common.signIn')}
            </Button>
          ) : null}
        </Alert>
      ) : null}
      <PressableFeedback testID="create-gen-ai-mode" onPress={onAI}>
        <Card>
          <Card.Body>
            <Card.Title>{t('generator.autoFillAI')}</Card.Title>
            <Card.Description>{t('generator.autoFillAIDesc')}</Card.Description>
          </Card.Body>
        </Card>
      </PressableFeedback>
      <PressableFeedback testID="create-gen-manual-mode" onPress={onManual}>
        <Card>
          <Card.Body>
            <Card.Title>{t('generator.enterManually')}</Card.Title>
            <Card.Description>
              {t('generator.enterManuallyDesc')}
            </Card.Description>
          </Card.Body>
        </Card>
      </PressableFeedback>
    </View>
  )
}

interface EditingBlockProps {
  items: EditableItem[]
  itemErrors: Record<string, string>[]
  ai: AIPlanInfo | null
  maxRunBinding: TextBinding
  restBinding: TextBinding
  warnBinding: TextBinding
  onAddItem: () => void
  onUpdateItem: (index: number, update: Partial<EditableItem>) => void
  onStartOver: () => void
  formError: string
}

function EditingBlock({
  items,
  itemErrors,
  ai,
  maxRunBinding,
  restBinding,
  warnBinding,
  onAddItem,
  onUpdateItem,
  onStartOver,
  formError
}: EditingBlockProps) {
  const { t } = useTranslation()
  return (
    <>
      <View className="gap-5">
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
        {/* A generic plan has its own warning to check the values. */}
        {ai && !ai.isGeneric && !ai.hasAllLimits ? (
          <Text className="text-muted text-xs">
            {t('aiSuggestions.limitsNotFound')}
          </Text>
        ) : null}

        <FormField
          binding={warnBinding}
          label={t('generator.warningThresholdPct')}
          description={t('generator.warningThresholdDesc')}
          placeholder="80"
          keyboardType="number-pad"
        />
      </View>

      {ai?.isGeneric ? (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {t('aiSuggestions.genericWarning')}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      ) : null}

      {items.length > 0 ? (
        <View className="gap-2">
          <Text className="text-foreground text-lg font-semibold">
            {t('generator.maintenanceTasks')}
          </Text>
          {ai?.modelInfo ? (
            <Text className="text-muted text-xs">{ai.modelInfo}</Text>
          ) : null}
          {items.map((item, index) => (
            <SuggestionCard
              key={index}
              item={item}
              errors={itemErrors[index]}
              onToggle={() => onUpdateItem(index, { selected: !item.selected })}
              onUpdate={update => onUpdateItem(index, update)}
            />
          ))}
        </View>
      ) : null}

      <Button variant="secondary" onPress={onAddItem}>
        {t('generator.addMaintenanceTask')}
      </Button>

      <Button variant="ghost" onPress={onStartOver}>
        {t('generator.startOver')}
      </Button>

      <AiSourcesList sources={ai?.sources ?? []} />

      <FormError message={formError} />
    </>
  )
}
