import { fireEvent, render, screen } from '@testing-library/react-native'

jest.mock('heroui-native', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  return {
    Button: Text,
    ListGroup: Object.assign(View, {
      Item: Pressable,
      ItemPrefix: View,
      ItemContent: View,
      ItemTitle: Text
    }),
    Separator: () => null,
    useThemeColor: () => 'black'
  }
})

import { AssignedMembersSection } from '../assigned-members-section'

it('tells a screen reader that pressing an unassigned member assigns them', async () => {
  const onAssign = jest.fn()
  await render(
    <AssignedMembersSection
      assignments={[]}
      unassignedMembers={[
        {
          id: 'member-1',
          organizationId: 'org-1',
          userId: 'user-1',
          joinedAt: '2026-01-01T00:00:00.000Z'
        }
      ]}
      getUserName={() => 'Olena'}
      onAssign={onAssign}
      onUnassign={() => {}}
    />
  )

  await fireEvent.press(screen.getByRole('button', { name: 'Assign, Olena' }))
  expect(onAssign).toHaveBeenCalledWith('user-1')
})
