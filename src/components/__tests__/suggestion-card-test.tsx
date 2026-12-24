import { render, screen } from '@testing-library/react-native'

jest.mock('heroui-native', () => {
  const { Pressable, Text, TextInput, View } =
    jest.requireActual('react-native')
  return {
    ControlField: Object.assign(Pressable, { Indicator: () => null }),
    Description: Text,
    FieldError: Text,
    Input: TextInput,
    Label: Text,
    Tabs: Object.assign(View, {
      List: View,
      Indicator: () => null,
      Trigger: View,
      Label: Text
    }),
    TextField: View
  }
})
jest.mock('@/lib/haptics', () => ({ selection: jest.fn() }))

import { type EditableItem, SuggestionCard } from '../suggestion-card'

const item: EditableItem = {
  taskName: 'Oil change',
  description: '',
  triggerType: 'hours',
  hoursText: '100',
  daysText: '',
  isOneTime: false,
  selected: true
}

const renderCard = (overrides: Partial<EditableItem>) =>
  render(
    <SuggestionCard
      item={{ ...item, ...overrides }}
      onToggle={() => {}}
      onUpdate={() => {}}
    />
  )

it.each([true, false])(
  'tells a screen reader whether the task is included: %s',
  async selected => {
    await renderCard({ selected })
    expect(
      screen.getByRole('checkbox', { name: 'Oil change', checked: selected })
    ).toBeOnTheScreen()
  }
)

it.each([true, false])(
  'tells a screen reader whether the task is one-time: %s',
  async isOneTime => {
    await renderCard({ isOneTime })
    expect(
      screen.getByRole('checkbox', {
        name: 'One-time task',
        checked: isOneTime
      })
    ).toBeOnTheScreen()
  }
)
