import { isLiquidGlassAvailable } from 'expo-glass-effect'
import { Stack, type NativeStackNavigationOptions } from 'expo-router'
import React from 'react'

import { ModalCloseButton } from '@/components/navigation/modal-close-button'
import { ReAuthBanner } from '@/components/re-auth-banner'
import { useAuthSession } from '@/lib/auth/session'
import { useTranslation } from '@/lib/i18n'
import { SelectedOrgProvider } from '@/lib/organization/use-selected-org'
import { PowerSyncProvider } from '@/lib/powersync'

// Puts the home screen behind a sheet that a deep link opens first, so saving,
// deleting and swiping down have a screen to go back to.
export const unstable_settings = {
  anchor: '(drawer)'
}

const glassAvailable = isLiquidGlassAvailable()

const formSheetOptions = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  headerShown: true,
  ...(glassAvailable
    ? { headerTransparent: true }
    : { headerBlurEffect: 'systemMaterial' }),
  headerLeft: () => <ModalCloseButton />
} satisfies NativeStackNavigationOptions

const compactSheetOptions = {
  ...formSheetOptions,
  sheetAllowedDetents: [0.5, 1.0],
  sheetExpandsWhenScrolledToEdge: true
} satisfies NativeStackNavigationOptions

const halfSheetOptions = {
  presentation: 'formSheet',
  sheetGrabberVisible: true,
  sheetAllowedDetents: [0.5, 1.0],
  sheetExpandsWhenScrolledToEdge: true,
  headerShown: true,
  ...(glassAvailable
    ? { headerTransparent: true }
    : { headerBlurEffect: 'systemMaterial' })
} satisfies NativeStackNavigationOptions

export default function ProtectedLayout() {
  const { identity } = useAuthSession()
  const { t } = useTranslation()

  if (!identity) return null

  return (
    <PowerSyncProvider userId={identity.userId}>
      <SelectedOrgProvider>
        <ReAuthBanner />
        {/* A form whose row id is a query parameter needs dangerouslySingular:
            without it, a link to another row changes the row under the open form. */}
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(drawer)" />
          <Stack.Screen name="re-auth" options={{ presentation: 'modal' }} />
          <Stack.Screen
            name="generator/create"
            options={{
              ...formSheetOptions,
              title: t('generator.newGenerator')
            }}
          />
          <Stack.Screen
            name="generator/[id]/settings"
            options={{
              ...formSheetOptions,
              title: t('generator.settings')
            }}
          />
          <Stack.Screen
            name="generator/[id]/activity"
            options={{ ...halfSheetOptions, title: t('tabs.activity') }}
          />
          <Stack.Screen
            name="generator/[id]/maintenance"
            options={{ ...formSheetOptions, title: t('tabs.maintenance') }}
          />
          <Stack.Screen
            name="generator/[id]/log-session"
            options={{
              ...compactSheetOptions,
              title: t('screens.logPastRun')
            }}
          />
          <Stack.Screen
            name="generator/[id]/template-details"
            options={{
              ...formSheetOptions,
              title: t('screens.taskDetails')
            }}
          />
          <Stack.Screen
            name="generator/[id]/edit-template"
            dangerouslySingular={(_, params) => String(params.templateId)}
            options={{
              ...formSheetOptions,
              title: t('screens.editTask')
            }}
          />
          <Stack.Screen
            name="generator/[id]/create-template"
            options={{ ...formSheetOptions, title: t('screens.newTask') }}
          />
          <Stack.Screen
            name="generator/[id]/record-maintenance"
            dangerouslySingular={(_, params) => String(params.templateId)}
            options={{
              ...compactSheetOptions,
              title: t('screens.recordMaintenance')
            }}
          />
          <Stack.Screen
            name="activity/edit-session"
            dangerouslySingular={(_, params) => String(params.sessionId)}
            options={{
              ...compactSheetOptions,
              title: t('screens.editRun')
            }}
          />
          <Stack.Screen
            name="activity/edit-maintenance"
            dangerouslySingular={(_, params) => String(params.recordId)}
            options={{
              ...compactSheetOptions,
              title: t('screens.editMaintenance')
            }}
          />
          <Stack.Screen
            name="organization/[id]/invite"
            options={{
              ...compactSheetOptions,
              title: t('screens.inviteMember')
            }}
          />
          <Stack.Screen
            name="organization/[id]/rename"
            options={{
              ...compactSheetOptions,
              title: t('screens.renameOrganization')
            }}
          />
        </Stack>
      </SelectedOrgProvider>
    </PowerSyncProvider>
  )
}
