import { useState } from 'react'

import { useSingleFlight } from '@/lib/hooks/use-single-flight'

import { appleNativeSignIn } from './apple-native-sign-in'

interface UseAppleSignInOptions {
  onSuccess?: (userId: string) => void | Promise<void>
}

export function useAppleSignIn(options?: UseAppleSignInOptions) {
  const { run, isPending } = useSingleFlight()
  const [error, setError] = useState('')

  async function signIn() {
    setError('')
    const result = await appleNativeSignIn()
    if (result.status === 'failed') setError(result.message)
    if (result.status === 'signed-in') await options?.onSuccess?.(result.userId)
  }

  return { isSigningIn: isPending, error, signIn: () => void run(signIn) }
}
