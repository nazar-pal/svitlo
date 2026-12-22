import { useRouter } from 'expo-router'
import { Button } from 'heroui-native'
import { useRef, useState } from 'react'
import { Pressable, Text, type TextInputInstance, View } from 'react-native'

import { FormError } from '@/components/form-error'
import { FormField } from '@/components/form/form-field'
import { KeyboardAwareScrollView } from '@/components/uniwind'
import { signInSchema, signUpSchema } from '@/data/shared/validation'
import { fail, ok } from '@/data/shared/result'
import { authClient } from '@/lib/auth/auth-client'
import { callAuth } from '@/lib/auth/call-auth'
import { type BuildResult, useForm, validateWithZod } from '@/lib/hooks/forms'
import { useTranslation } from '@/lib/i18n'

type AuthValues = {
  name: string
  email: string
  password: string
  confirmPassword: string
}

type AuthInput =
  | { kind: 'sign-in'; email: string; password: string }
  | { kind: 'sign-up'; name: string; email: string; password: string }

export default function EmailAuthScreen() {
  const router = useRouter()
  const { t } = useTranslation()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')

  const emailRef = useRef<TextInputInstance>(null)
  const passwordRef = useRef<TextInputInstance>(null)
  const confirmPasswordRef = useRef<TextInputInstance>(null)

  const isSignUp = mode === 'sign-up'

  const { form, submit, formError, clearFormError, isSubmitting, bind } =
    useForm<AuthValues, AuthInput>({
      initial: { name: '', email: '', password: '', confirmPassword: '' },
      build: (values): BuildResult<AuthInput> => {
        if (isSignUp) {
          const parsed = validateWithZod(signUpSchema, values)
          if (!parsed.ok) return parsed
          return {
            ok: true,
            data: {
              kind: 'sign-up',
              name: parsed.data.name.trim(),
              email: parsed.data.email.trim().toLowerCase(),
              password: parsed.data.password
            }
          }
        }
        const parsed = validateWithZod(signInSchema, {
          email: values.email,
          password: values.password
        })
        if (!parsed.ok) return parsed
        return {
          ok: true,
          data: {
            kind: 'sign-in',
            email: parsed.data.email.trim().toLowerCase(),
            password: parsed.data.password
          }
        }
      },
      mutate: async input => {
        const result = await callAuth<unknown>(() =>
          input.kind === 'sign-up'
            ? authClient.signUp.email({
                name: input.name,
                email: input.email,
                password: input.password
              })
            : authClient.signIn.email({
                email: input.email,
                password: input.password
              })
        )
        if (result.ok) return ok
        return fail('AUTH_FAILED', {
          message: result.serverMessage ?? result.message
        })
      },
      onSuccess: () => router.back()
    })

  const nameBinding = bind.text('name')
  const emailBinding = bind.text('email')
  const passwordBinding = bind.text('password')
  const confirmPasswordBinding = bind.text('confirmPassword')

  function toggleMode() {
    form.patch({ password: '', confirmPassword: '' })
    clearFormError()
    setMode(isSignUp ? 'sign-in' : 'sign-up')
  }

  return (
    <KeyboardAwareScrollView
      className="bg-background flex-1"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="px-6 py-10"
      keyboardShouldPersistTaps="handled"
      bottomOffset={16}
    >
      <View className="mx-auto w-full max-w-110 flex-1 justify-center gap-8">
        <Text className="text-foreground text-3xl font-bold">
          {isSignUp ? t('auth.createAccount') : t('auth.signInWithEmail')}
        </Text>

        <View className="gap-4">
          {isSignUp && (
            <FormField
              binding={nameBinding}
              label={t('auth.name')}
              testID="email-auth-name-input"
              placeholder={t('auth.namePlaceholder')}
              autoCapitalize="words"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={() => emailRef.current?.focus()}
            />
          )}

          <FormField
            binding={emailBinding}
            label={t('auth.email')}
            ref={emailRef}
            testID="email-auth-email-input"
            placeholder={t('auth.emailPlaceholder')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <FormField
            binding={passwordBinding}
            label={t('auth.password')}
            description={isSignUp ? t('auth.passwordHint') : undefined}
            ref={passwordRef}
            testID="email-auth-password-input"
            placeholder={
              isSignUp ? t('auth.createPassword') : t('auth.enterPassword')
            }
            secureTextEntry
            autoCapitalize="none"
            // This form exists only in development builds. With a password type,
            // iOS suggests a strong password, which swallows typed text.
            textContentType="oneTimeCode"
            returnKeyType={isSignUp ? 'next' : 'done'}
            onSubmitEditing={() =>
              isSignUp ? confirmPasswordRef.current?.focus() : submit()
            }
          />

          {isSignUp && (
            <FormField
              binding={confirmPasswordBinding}
              label={t('auth.confirmPassword')}
              ref={confirmPasswordRef}
              testID="email-auth-confirm-password-input"
              placeholder={t('auth.confirmPasswordPlaceholder')}
              secureTextEntry
              autoCapitalize="none"
              textContentType="oneTimeCode"
              returnKeyType="done"
              onSubmitEditing={submit}
            />
          )}
        </View>

        <FormError message={formError} />

        <Button
          testID="email-auth-submit-button"
          variant="primary"
          isDisabled={isSubmitting}
          onPress={submit}
        >
          {isSubmitting
            ? isSignUp
              ? t('auth.creatingAccount')
              : t('auth.signingIn')
            : isSignUp
              ? t('auth.createAccount')
              : t('auth.signIn')}
        </Button>

        <Pressable testID="email-auth-toggle-mode" onPress={toggleMode}>
          <Text className="text-muted text-center text-sm">
            {isSignUp
              ? t('auth.alreadyHaveAccount')
              : t('auth.dontHaveAccount')}
            <Text className="text-foreground font-semibold">
              {isSignUp ? t('auth.signIn') : t('auth.signUp')}
            </Text>
          </Text>
        </Pressable>
      </View>
    </KeyboardAwareScrollView>
  )
}
