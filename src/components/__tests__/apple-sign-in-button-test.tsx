import { render } from '@testing-library/react-native'

const mockNativeButton = jest.fn()
jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationButton: (props: { buttonStyle: string }) => {
    mockNativeButton(props.buttonStyle)
    return null
  },
  AppleAuthenticationButtonType: { CONTINUE: 'continue' },
  AppleAuthenticationButtonStyle: { WHITE: 'white', BLACK: 'black' }
}))
jest.mock('uniwind', () => ({ useUniwind: jest.fn() }))
jest.mock('heroui-native', () => ({ Spinner: () => null }))
jest.mock('@/components/form-error', () => ({ FormError: () => null }))

import { useUniwind } from 'uniwind'

import { AppleSignInButton } from '../apple-sign-in-button'

it.each([
  ['light', 'black'],
  ['dark', 'white']
])('stands out in the %s theme', async (theme, style) => {
  jest.mocked(useUniwind as jest.Mock).mockReturnValue({ theme })
  await render(
    <AppleSignInButton isSigningIn={false} error="" onPress={() => {}} />
  )

  expect(mockNativeButton).toHaveBeenLastCalledWith(style)
})
