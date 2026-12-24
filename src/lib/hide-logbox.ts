import { LogBox } from 'react-native'

import { env } from '@/env'

// Set by e2e/backend/local.env. The LogBox toast covers the tab bar, so after
// any console.error the next tab tap of a Maestro flow would open LogBox
// instead. Errors still reach the terminal, and a crash still opens LogBox.
if (__DEV__ && env.EXPO_PUBLIC_HIDE_LOGBOX === 'true') LogBox.ignoreAllLogs()
