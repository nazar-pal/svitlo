import { ORPCError } from '@orpc/client'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { Alert, type AlertButton } from 'react-native'

import type { AIPort, SuggestionPlan } from '@/data/client/ai/ai-port'
import { createGeneratorWithMaintenance } from '@/data/client/mutations'

import CreateGeneratorScreen from '../screen'

const mockBack = jest.fn()
const mockPush = jest.fn()
interface MockHeaderOptions {
  headerLeft?: () => ReactNode
  headerRight?: () => ReactNode
}
const mockHeaderOptions: MockHeaderOptions = {}
let mockSelectedOrgId: string | null = 'org-1'
let mockIsOrgsLoading = false
const mockPort = {
  checkConnectivity: async () => true,
  hasConsent: () => true,
  rememberConsent: () => {},
  requestPlan: jest.fn<
    ReturnType<AIPort['requestPlan']>,
    Parameters<AIPort['requestPlan']>
  >(),
  alertPrompt: async () => true,
  alertError: async () => {},
  sleep: () => new Promise<void>(() => {})
} satisfies AIPort

jest.mock('@/data/client/ai/ai-port-default', () => ({
  defaultAIPort: () => mockPort
}))
jest.mock('@/data/client/mutations', () => ({
  createGeneratorWithMaintenance: jest.fn(async () => ({ ok: true }))
}))
jest.mock('@/lib/powersync', () => ({ useLocalUserId: () => 'user-1' }))
jest.mock('@/lib/organization/use-selected-org', () => ({
  useSelectedOrg: () => ({ selectedOrgId: mockSelectedOrgId })
}))
jest.mock('@/lib/organization/use-user-orgs', () => ({
  useUserOrgs: () => ({ isOrgsLoading: mockIsOrgsLoading })
}))
jest.mock('@/lib/hooks/forms/use-discard-guard', () => ({
  useDiscardGuard: () => () => {}
}))
jest.mock('@/lib/haptics', () => ({
  notifySuccess: () => {},
  notifyWarning: () => {},
  selection: () => {}
}))
jest.mock('expo-router', () => {
  // Like the real one, keeps earlier options that the new ones do not mention.
  function Screen({ options }: { options: MockHeaderOptions }) {
    const store: MockHeaderOptions = Object.assign(mockHeaderOptions, options)
    return (
      <>
        {store.headerLeft?.()}
        {store.headerRight?.()}
      </>
    )
  }
  return {
    Stack: { Screen },
    useRouter: () => ({ back: mockBack, push: mockPush })
  }
})
jest.mock('@/components/navigation/header-submit-button', () => {
  const { Pressable } = jest.requireActual('react-native')
  return {
    HeaderSubmitButton: ({
      onPress,
      isDisabled
    }: {
      onPress: () => void
      isDisabled?: boolean
    }) => (
      <Pressable
        testID="header-submit"
        onPress={onPress}
        disabled={isDisabled}
      />
    )
  }
})
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
  return {
    Host: ({ children }: { children: ReactNode }) => children,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    )
  }
})
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  font: () => ({}),
  labelStyle: () => ({})
}))
jest.mock('@/components/ai-loader', () => {
  const { Text } = jest.requireActual('react-native')
  return { AiLoader: ({ label }: { label: string }) => <Text>{label}</Text> }
})
jest.mock('@/components/uniwind', () => {
  const { View } = jest.requireActual('react-native')
  return { KeyboardAwareScrollView: View }
})
jest.mock('@/components/form/form-keyboard-toolbar', () => ({
  FormKeyboardToolbar: () => null
}))
jest.mock('heroui-native', () => {
  const { createContext, use } = jest.requireActual('react')
  const { Pressable, Text, TextInput, View } =
    jest.requireActual('react-native')
  const Invalid = createContext(false)
  const Box = ({ children }: { children?: ReactNode }) => (
    <View>{children}</View>
  )
  const Label = ({ children }: { children?: ReactNode }) => (
    <Text>{children}</Text>
  )
  const Press = ({
    children,
    onPress,
    testID
  }: {
    children?: ReactNode
    onPress?: () => void
    testID?: string
  }) => (
    <Pressable onPress={onPress} testID={testID}>
      {typeof children === 'string' ? <Text>{children}</Text> : children}
    </Pressable>
  )
  return {
    Alert: Object.assign(Box, {
      Indicator: () => null,
      Content: Box,
      Description: Label
    }),
    Button: Press,
    Card: Object.assign(Box, { Body: Box, Title: Label, Description: Label }),
    ControlField: Object.assign(
      ({
        children,
        onSelectedChange
      }: {
        children?: ReactNode
        onSelectedChange?: () => void
      }) => <Pressable onPress={onSelectedChange}>{children}</Pressable>,
      { Indicator: () => null }
    ),
    Description: Label,
    FieldError: ({ children }: { children?: ReactNode }) =>
      use(Invalid) ? <Text>{children}</Text> : null,
    Input: ({
      value,
      onChangeText,
      testID
    }: {
      value: string
      onChangeText: (text: string) => void
      testID?: string
    }) => (
      <TextInput value={value} onChangeText={onChangeText} testID={testID} />
    ),
    Label,
    PressableFeedback: Press,
    Tabs: Object.assign(Box, {
      List: Box,
      Indicator: () => null,
      Trigger: Box,
      Label
    }),
    TextField: ({
      children,
      isInvalid = false
    }: {
      children?: ReactNode
      isInvalid?: boolean
    }) => <Invalid value={isInvalid}>{children}</Invalid>
  }
})

const plan: SuggestionPlan = {
  maxConsecutiveRunHours: 12.5,
  requiredRestHours: 3,
  tasks: [
    {
      taskName: 'Oil change',
      description: 'Change oil',
      triggerType: 'hours',
      triggerHoursInterval: 100,
      triggerCalendarDays: null,
      isOneTime: false
    }
  ],
  sources: [],
  modelInfo: 'Found the manual',
  isGeneric: false
}

const createMock = jest.mocked(createGeneratorWithMaintenance)
const submitButton = () => screen.getByTestId('header-submit')

function pressAlertButton(text: string) {
  const buttons: AlertButton[] =
    jest.mocked(Alert.alert).mock.lastCall?.[2] ?? []
  const button = buttons.find(b => b.text === text)
  if (!button) throw new Error(`no alert button "${text}"`)
  return act(() => button.onPress?.())
}

async function openDetails() {
  const view = await render(<CreateGeneratorScreen />)
  await fireEvent.changeText(
    screen.getByTestId('create-gen-title-input'),
    'Yard'
  )
  await fireEvent.changeText(
    screen.getByTestId('create-gen-model-input'),
    'Honda EU2200i'
  )
  await fireEvent.press(submitButton())
  return view
}

async function acceptPlan(overrides?: Partial<SuggestionPlan>) {
  mockPort.requestPlan.mockResolvedValue({ ...plan, ...overrides })
  await fireEvent.press(screen.getByText('Auto-fill with AI'))
  await screen.findByDisplayValue('Oil change')
}

beforeEach(() => {
  jest.clearAllMocks()
  mockSelectedOrgId = 'org-1'
  mockIsOrgsLoading = false
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})

it('saves only once the limits and tasks are on screen', async () => {
  let resolvePlan: (plan: SuggestionPlan) => void = () => {}
  mockPort.requestPlan.mockReturnValue(
    new Promise(resolve => (resolvePlan = resolve))
  )
  await openDetails()
  expect(submitButton()).toBeDisabled()

  await fireEvent.press(screen.getByText('Auto-fill with AI'))
  await screen.findByText('Researching Honda EU2200i...')
  expect(submitButton()).toBeDisabled()

  await waitFor(() => expect(mockPort.requestPlan).toHaveBeenCalled())
  await act(async () => resolvePlan(plan))
  await screen.findByDisplayValue('Oil change')
  await fireEvent.press(submitButton())

  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
  const [userId, generator, tasks] = createMock.mock.calls[0]
  expect(userId).toBe('user-1')
  expect(generator).toMatchObject({
    maxConsecutiveRunHours: 12.5,
    requiredRestHours: 3
  })
  expect(tasks).toMatchObject([
    { taskName: 'Oil change', triggerHoursInterval: 100 }
  ])
})

const LIMITS_NOTE = /filled in with default values/
const GENERIC_WARNING = /generic maintenance template/

it.each([
  [
    'both limits are',
    { maxConsecutiveRunHours: null, requiredRestHours: null }
  ],
  ['one limit is', { requiredRestHours: null }]
])('says so when %s missing from the plan', async (_, missing) => {
  await openDetails()
  await acceptPlan(missing)

  expect(screen.getByDisplayValue('4')).toBeTruthy()
  expect(screen.getByText(LIMITS_NOTE)).toBeTruthy()
})

it('does not mention default limits when the plan has both', async () => {
  await openDetails()
  await acceptPlan()

  expect(screen.queryByText(LIMITS_NOTE)).toBeNull()
})

it('shows only the generic warning for a generic plan without limits', async () => {
  await openDetails()
  await acceptPlan({ isGeneric: true, requiredRestHours: null })

  expect(screen.getByText(GENERIC_WARNING)).toBeTruthy()
  expect(screen.queryByText(LIMITS_NOTE)).toBeNull()
})

it('accepts a decimal comma in the limits and in a task', async () => {
  await openDetails()
  await acceptPlan()

  await fireEvent.changeText(screen.getByDisplayValue('12.5'), '7,5')
  // Typed one key at a time, as on the decimal pad.
  await fireEvent.changeText(screen.getByDisplayValue('100'), '2,')
  await fireEvent.changeText(screen.getByDisplayValue('2,'), '2,5')
  await fireEvent.press(submitButton())

  await waitFor(() => expect(createMock).toHaveBeenCalled())
  const [, generator, tasks] = createMock.mock.calls[0]
  expect(generator.maxConsecutiveRunHours).toBe(7.5)
  expect(tasks[0].triggerHoursInterval).toBe(2.5)
})

it('points at a task without a name instead of dropping it', async () => {
  await openDetails()
  await acceptPlan()

  await fireEvent.changeText(screen.getByDisplayValue('Oil change'), ' ')
  await fireEvent.press(submitButton())

  expect(createMock).not.toHaveBeenCalled()
  expect(screen.getByText('Must not be empty')).toBeTruthy()
  expect(screen.getByText(/Some maintenance tasks are incomplete/)).toBeTruthy()
})

it('says to check the limits, whose fields may be scrolled out of view', async () => {
  await openDetails()
  await acceptPlan()

  await fireEvent.changeText(screen.getByDisplayValue('3'), '0')
  await fireEvent.press(submitButton())

  expect(createMock).not.toHaveBeenCalled()
  expect(screen.getByText('Must be greater than 0')).toBeTruthy()
  expect(Alert.alert).toHaveBeenCalledTimes(1)
  expect(Alert.alert).toHaveBeenCalledWith(
    'Check the Limits',
    'Fix the marked fields at the top of this step to save the generator.'
  )
})

it('marks an invalid limit without an alert when there are no tasks', async () => {
  await openDetails()
  await fireEvent.press(screen.getByTestId('create-gen-manual-mode'))
  await fireEvent.changeText(screen.getByDisplayValue('4'), '0')
  await fireEvent.press(submitButton())
  expect(createMock).not.toHaveBeenCalled()
  expect(screen.getByText('Must be greater than 0')).toBeTruthy()
  expect(Alert.alert).not.toHaveBeenCalled()
})

it('stops asking to sign in again once Sign In is pressed', async () => {
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
  mockPort.requestPlan.mockRejectedValue(new ORPCError('UNAUTHORIZED'))
  await openDetails()
  await fireEvent.press(screen.getByText('Auto-fill with AI'))
  await screen.findByText('Sign in again to use AI suggestions.')
  warnSpy.mockRestore()

  await fireEvent.press(screen.getByText('Sign In'))
  expect(mockPush).toHaveBeenCalledWith('/(protected)/re-auth')
  expect(screen.queryByText('Sign in again to use AI suggestions.')).toBeNull()
  expect(screen.getByText('Auto-fill with AI')).toBeTruthy()
})

it('starting over drops the plan and its limits', async () => {
  await openDetails()
  await acceptPlan()

  await fireEvent.press(screen.getByText('Start Over'))
  await pressAlertButton('Start Over')

  await fireEvent.press(screen.getByTestId('create-gen-manual-mode'))
  expect(screen.queryByDisplayValue('Oil change')).toBeNull()
  expect(screen.getByDisplayValue('8')).toBeTruthy()
  expect(screen.getByDisplayValue('4')).toBeTruthy()
})

it('offers to start over when the model changes after a plan was made', async () => {
  await openDetails()
  await acceptPlan()

  await fireEvent.press(screen.getByText('Back'))
  await fireEvent.press(submitButton())
  expect(Alert.alert).not.toHaveBeenCalled()

  await fireEvent.press(screen.getByText('Back'))
  await fireEvent.changeText(
    screen.getByTestId('create-gen-model-input'),
    'Honda EU7000is'
  )
  await fireEvent.press(submitButton())
  await pressAlertButton('Start Over')

  expect(screen.getByText('Auto-fill with AI')).toBeTruthy()
})

it('asks about a changed model once, until the model changes again', async () => {
  async function goBackAndNext(model?: string) {
    await fireEvent.press(screen.getByText('Back'))
    if (model)
      await fireEvent.changeText(
        screen.getByTestId('create-gen-model-input'),
        model
      )
    await fireEvent.press(submitButton())
  }
  await openDetails()
  await acceptPlan()

  await goBackAndNext('Honda EU7000is')
  expect(Alert.alert).toHaveBeenCalledTimes(1)
  await pressAlertButton('Keep Plan')
  expect(screen.getByDisplayValue('Oil change')).toBeTruthy()

  await goBackAndNext()
  expect(Alert.alert).toHaveBeenCalledTimes(1)

  await goBackAndNext('Honda EU3000is')
  expect(Alert.alert).toHaveBeenCalledTimes(2)
  await pressAlertButton('Start Over')

  // The answer belonged to the plan that was dropped.
  await acceptPlan()
  await goBackAndNext('Honda EU7000is')
  expect(Alert.alert).toHaveBeenCalledTimes(3)
})

it('shows the close button again after going back to the first step', async () => {
  await openDetails()
  expect(screen.queryByText('Close')).toBeNull()

  await fireEvent.press(screen.getByText('Back'))
  expect(screen.queryByText('Back')).toBeNull()
  expect(screen.getByText('Close')).toBeTruthy()
})

it('going back while researching cancels the request', async () => {
  mockPort.requestPlan.mockReturnValue(new Promise(() => {}))
  await openDetails()
  await fireEvent.press(screen.getByText('Auto-fill with AI'))
  await waitFor(() => expect(mockPort.requestPlan).toHaveBeenCalled())

  await fireEvent.press(screen.getByText('Back'))
  expect(mockPort.requestPlan.mock.calls[0][1].aborted).toBe(true)

  await fireEvent.press(submitButton())
  expect(screen.getByText('Auto-fill with AI')).toBeTruthy()
})

it('saves everything the user entered and the plan suggested', async () => {
  await render(<CreateGeneratorScreen />)
  const type = (testID: string, text: string) =>
    fireEvent.changeText(screen.getByTestId(testID), text)
  await type('create-gen-title-input', 'Yard')
  await type('create-gen-model-input', 'Honda EU2200i')
  // Only the description is still empty.
  await fireEvent.changeText(screen.getByDisplayValue(''), 'Behind the shed')
  await fireEvent.press(submitButton())
  await acceptPlan({
    tasks: [
      {
        taskName: 'Oil change',
        description: 'Break-in oil',
        triggerType: 'whichever_first',
        triggerHoursInterval: 20,
        triggerCalendarDays: 30,
        isOneTime: true
      }
    ]
  })
  await fireEvent.changeText(screen.getByDisplayValue('80'), '65')
  await fireEvent.press(submitButton())

  await waitFor(() => expect(createMock).toHaveBeenCalled())
  expect(createMock).toHaveBeenCalledWith(
    'user-1',
    {
      organizationId: 'org-1',
      title: 'Yard',
      model: 'Honda EU2200i',
      description: 'Behind the shed',
      maxConsecutiveRunHours: 12.5,
      requiredRestHours: 3,
      runWarningThresholdPct: 65
    },
    [
      {
        taskName: 'Oil change',
        description: 'Break-in oil',
        triggerType: 'whichever_first',
        triggerHoursInterval: 20,
        triggerCalendarDays: 30,
        isOneTime: true
      }
    ]
  )
})

it('leaves out a suggested task the user unticks', async () => {
  await openDetails()
  await acceptPlan()
  await fireEvent.press(screen.getByText('Oil change'))
  await fireEvent.press(submitButton())

  await waitFor(() => expect(createMock).toHaveBeenCalled())
  expect(createMock.mock.calls[0][2]).toEqual([])
})

it('explains that the daily AI limit is reached', async () => {
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
  mockPort.requestPlan.mockRejectedValue(new ORPCError('TOO_MANY_REQUESTS'))
  await openDetails()
  await fireEvent.press(screen.getByText('Auto-fill with AI'))

  expect(await screen.findByText(/daily limit/)).toBeTruthy()
  expect(screen.queryByText('Sign In')).toBeNull()
  warnSpy.mockRestore()
})

it('starting over clears the errors of the dropped plan', async () => {
  await openDetails()
  await acceptPlan()
  await fireEvent.changeText(screen.getByDisplayValue('3'), '0')
  await fireEvent.press(submitButton())
  expect(screen.getByText('Must be greater than 0')).toBeTruthy()

  await fireEvent.press(screen.getByText('Start Over'))
  await pressAlertButton('Start Over')
  await fireEvent.press(screen.getByTestId('create-gen-manual-mode'))
  expect(screen.queryByText('Must be greater than 0')).toBeNull()
})

it('does not leave the first step without a model', async () => {
  await render(<CreateGeneratorScreen />)
  await fireEvent.changeText(
    screen.getByTestId('create-gen-title-input'),
    'Yard'
  )
  await fireEvent.press(submitButton())

  expect(screen.getByText('Model is required')).toBeTruthy()
  expect(screen.queryByText('Auto-fill with AI')).toBeNull()
})

it('saves to the organization it was opened for when the selection changes', async () => {
  const { rerender } = await openDetails()
  await fireEvent.press(screen.getByTestId('create-gen-manual-mode'))

  mockSelectedOrgId = 'org-2'
  await rerender(<CreateGeneratorScreen />)
  await fireEvent.press(submitButton())

  await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
  expect(createMock.mock.calls[0][1].organizationId).toBe('org-1')
})

it('ignores the selection until the organizations have loaded', async () => {
  mockIsOrgsLoading = true
  mockSelectedOrgId = 'org-2'
  const { rerender } = await openDetails()
  await fireEvent.press(screen.getByTestId('create-gen-manual-mode'))

  mockIsOrgsLoading = false
  mockSelectedOrgId = 'org-1'
  await rerender(<CreateGeneratorScreen />)
  await fireEvent.press(submitButton())

  await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
  expect(createMock.mock.calls[0][1].organizationId).toBe('org-1')
})

it('says so when there is no organization to save to', async () => {
  mockSelectedOrgId = null
  await openDetails()
  await fireEvent.press(screen.getByTestId('create-gen-manual-mode'))
  await fireEvent.press(submitButton())

  expect(screen.getByText('Organization not found')).toBeTruthy()
  expect(createMock).not.toHaveBeenCalled()
})
