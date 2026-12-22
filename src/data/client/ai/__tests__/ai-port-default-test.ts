import { defaultAIPort } from '../ai-port-default'

jest.mock('@/data/client/rpc-client', () => ({ rpcClient: {} }))
jest.mock('expo-network', () => ({}))

it('remembers consent on the device, separately for each user', () => {
  expect(defaultAIPort('user-1').hasConsent()).toBe(false)

  defaultAIPort('user-1').rememberConsent()

  expect(defaultAIPort('user-1').hasConsent()).toBe(true)
  expect(defaultAIPort('user-2').hasConsent()).toBe(false)
})
