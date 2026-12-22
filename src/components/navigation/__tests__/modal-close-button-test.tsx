import { fireEvent, render, screen } from '@testing-library/react-native'

const mockRouter = {
  canGoBack: jest.fn(),
  back: jest.fn(),
  replace: jest.fn()
}
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }))
jest.mock('@expo/ui/swift-ui', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native')
  return {
    Host: View,
    Button: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    )
  }
})
jest.mock('@expo/ui/swift-ui/modifiers', () => ({
  font: jest.fn(),
  labelStyle: jest.fn()
}))

import { ModalCloseButton } from '../modal-close-button'

beforeEach(() => jest.clearAllMocks())

describe('ModalCloseButton', () => {
  it('goes back to the screen that opened the modal', async () => {
    mockRouter.canGoBack.mockReturnValue(true)
    await render(<ModalCloseButton />)
    await fireEvent.press(screen.getByText('Close'))

    expect(mockRouter.back).toHaveBeenCalledTimes(1)
    expect(mockRouter.replace).not.toHaveBeenCalled()
  })

  it('goes home when a deep link opened the modal first', async () => {
    mockRouter.canGoBack.mockReturnValue(false)
    await render(<ModalCloseButton />)
    await fireEvent.press(screen.getByText('Close'))

    expect(mockRouter.replace).toHaveBeenCalledWith('/')
    expect(mockRouter.back).not.toHaveBeenCalled()
  })
})
