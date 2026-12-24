import { fireEvent, render, screen } from '@testing-library/react-native'

import { createInvitation } from '@/data/client/mutations'
import { fail, ok } from '@/data/shared/result'

import InviteMemberScreen from '../invite/screen'

const mockBack = jest.fn()

jest.mock('expo-router', () => ({
  usePreventRemove: () => jest.fn(),
  useRouter: () => ({ back: mockBack })
}))
jest.mock(
  '@/components/form/form-screen',
  () =>
    jest.requireActual('@/components/form/__tests__/mock-form')
      .mockFormScreenModule
)
jest.mock(
  '@/components/form/form-field',
  () =>
    jest.requireActual('@/components/form/__tests__/mock-form')
      .mockFormFieldModule
)
jest.mock('@/lib/haptics', () => ({ notifySuccess: jest.fn() }))
jest.mock('@/data/client/mutations', () => ({ createInvitation: jest.fn() }))
jest.mock('@/lib/hooks/use-authed-params', () => ({
  useAuthedParams: () => ({ userId: 'admin-1', params: { id: 'org-1' } })
}))

const createMock = jest.mocked(createInvitation)

beforeEach(() => jest.clearAllMocks())

it('says why an email that was already invited cannot be invited again', async () => {
  createMock.mockResolvedValue(fail('INVITATION_ALREADY_SENT'))
  await render(<InviteMemberScreen />)
  await fireEvent.changeText(screen.getByTestId('Email Address'), 'a@b.com')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(screen.getByText('Invitation already sent to this email')).toBeTruthy()
  expect(mockBack).not.toHaveBeenCalled()
})

it('sends the normalised email and closes', async () => {
  createMock.mockResolvedValue(ok)
  await render(<InviteMemberScreen />)
  await fireEvent.changeText(screen.getByTestId('Email Address'), ' A@B.com ')
  await fireEvent.press(screen.getByTestId('submit'))

  expect(createMock).toHaveBeenCalledWith('admin-1', {
    organizationId: 'org-1',
    inviteeEmail: 'a@b.com'
  })
  expect(mockBack).toHaveBeenCalledTimes(1)
})
