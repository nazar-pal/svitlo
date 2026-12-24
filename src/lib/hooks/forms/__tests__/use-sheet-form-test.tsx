import { act, fireEvent, screen } from '@testing-library/react-native'
import { Stack, router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { Alert, Pressable, Text, TextInput, View } from 'react-native'

import { fail, ok, type MutationResult } from '@/data/shared/result'

import { useSheetForm } from '../use-sheet-form'

jest.mock('@/lib/haptics', () => ({
  notifySuccess: jest.fn(),
  notifyWarning: jest.fn()
}))
jest.mock('@/lib/i18n', () => ({ t: (key: string) => key }))
jest.mock('@/lib/i18n/translate-mutation-error', () => ({
  translateMutationError: (error: { code: string }) => error.code
}))

const mutate = jest.fn<Promise<MutationResult>, [{ name: string }]>()

function Sheet() {
  const { submit, bind, formError } = useSheetForm({
    initial: { name: '' },
    build: values => ({ ok: true, data: values }),
    mutate
  })
  const name = bind.text('name')
  return (
    <View>
      <TextInput
        testID="name"
        value={name.value}
        onChangeText={name.onChangeText}
      />
      <Pressable testID="save" onPress={() => submit()} />
      <Text>{formError}</Text>
    </View>
  )
}

async function openSheet() {
  await renderRouter(
    {
      _layout: () => <Stack />,
      index: () => <Text>home</Text>,
      // A real route name, because `router.push` only accepts those.
      're-auth': Sheet
    },
    { initialUrl: '/' }
  )
  await act(async () => router.push('/re-auth'))
  expect(screen).toHavePathname('/re-auth')
}

describe('useSheetForm', () => {
  const alert = jest.spyOn(Alert, 'alert')

  beforeEach(() => {
    alert.mockReset()
    mutate.mockReset()
  })

  it('closes an untouched form without asking', async () => {
    await openSheet()
    await act(async () => router.back())

    expect(alert).not.toHaveBeenCalled()
    expect(screen).toHavePathname('/')
  })

  it('asks before closing a form with unsaved input', async () => {
    await openSheet()
    await fireEvent.changeText(screen.getByTestId('name'), 'Oil change')
    await act(async () => router.back())

    expect(screen).toHavePathname('/re-auth')
    expect(alert).toHaveBeenCalledTimes(1)

    const discard = alert.mock.calls[0][2]?.find(
      button => button.style === 'destructive'
    )
    await act(async () => discard?.onPress?.())
    expect(screen).toHavePathname('/')
  })

  it('closes after a save without asking', async () => {
    mutate.mockResolvedValue(ok)
    await openSheet()
    await fireEvent.changeText(screen.getByTestId('name'), 'Oil change')
    await fireEvent.press(screen.getByTestId('save'))

    expect(mutate).toHaveBeenCalledWith({ name: 'Oil change' })
    expect(alert).not.toHaveBeenCalled()
    expect(screen).toHavePathname('/')
  })

  it('stays open and keeps guarding when the save is refused', async () => {
    mutate.mockResolvedValue(fail('ALREADY_MEMBER'))
    await openSheet()
    await fireEvent.changeText(screen.getByTestId('name'), 'Oil change')
    await fireEvent.press(screen.getByTestId('save'))

    expect(screen.getByText('ALREADY_MEMBER')).toBeTruthy()
    await act(async () => router.back())
    expect(alert).toHaveBeenCalledTimes(1)
    expect(screen).toHavePathname('/re-auth')
  })
})
