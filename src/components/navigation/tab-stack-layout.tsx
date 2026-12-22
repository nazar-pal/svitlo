import { DrawerTriggerButton } from './drawer-trigger-button'
import { isLiquidGlassAvailable } from 'expo-glass-effect'
import { Stack } from 'expo-router'
import { useThemeColor } from 'heroui-native'

export function TabStackLayout({
  title,
  gestureEnabled = true
}: {
  title: string
  gestureEnabled?: boolean
}) {
  const tabBarBackgroundColor = useThemeColor('background')

  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerLargeTitleEnabled: true,
        headerLargeTitleShadowVisible: false,
        headerShadowVisible: false,
        headerLeft: () => <DrawerTriggerButton />
      }}
    >
      <Stack.Screen
        name={'index'}
        options={{
          title,
          gestureEnabled,
          headerShown: true,
          // Any headerStyle.backgroundColor disables the system glass header.
          headerStyle: isLiquidGlassAvailable()
            ? undefined
            : { backgroundColor: tabBarBackgroundColor }
        }}
      />
    </Stack>
  )
}
