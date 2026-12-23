import type { ConfigContext, ExpoConfig } from 'expo/config'

const APP_ID_PREFIX = 'com.devnazar.svitlo'
export const APP_SCHEME = 'svitlo'

export function getAppIdentifier() {
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT

  if (variant === 'development') return `${APP_ID_PREFIX}.dev`
  if (variant === 'preview') return `${APP_ID_PREFIX}.preview`

  return APP_ID_PREFIX
}

export function getAppName() {
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT

  if (variant === 'development') return 'Svitlo (Dev)'
  if (variant === 'preview') return 'Svitlo (Preview)'

  return 'Svitlo'
}

const EAS_PROJECT_ID = 'b2d90d72-b3bf-4519-a298-bca139cf9ce9'
const EAS_APP_OWNER = 'devnazar'

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  owner: EAS_APP_OWNER,
  name: getAppName(),
  slug: 'svitlo',
  version: '1.1.0',
  orientation: 'portrait',
  platforms: ['ios', 'web'],
  icon: './assets/images/icon.png',
  scheme: APP_SCHEME,
  userInterfaceStyle: 'automatic',
  ios: {
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      CFBundleAllowMixedLocalizations: true,
      CFBundleLocalizations: ['en', 'uk']
    },
    icon: './assets/app.icon',
    supportsTablet: false,
    bundleIdentifier: getAppIdentifier(),
    usesAppleSignIn: true,
    // Keep in step with the privacy policy and the App Store privacy answers.
    // Data collected by SDKs, such as the installation id that expo-updates sends
    // to Expo, is left out: Apple asks for it in the App Store answers, not here.
    // `pod install` merges the required-reason API entries into the same file.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        'NSPrivacyCollectedDataTypeName',
        'NSPrivacyCollectedDataTypeEmailAddress',
        'NSPrivacyCollectedDataTypeUserID',
        'NSPrivacyCollectedDataTypeOtherUserContent',
        // IP address and user agent stored with each sign-in session
        'NSPrivacyCollectedDataTypeOtherDataTypes'
      ].map(type => ({
        NSPrivacyCollectedDataType: type,
        NSPrivacyCollectedDataTypeLinked: true,
        NSPrivacyCollectedDataTypeTracking: false,
        NSPrivacyCollectedDataTypePurposes: [
          'NSPrivacyCollectedDataTypePurposeAppFunctionality'
        ]
      }))
    }
  },
  web: {
    bundler: 'metro',
    output: 'static',
    favicon: './assets/images/favicon.png'
  },
  plugins: [
    ['expo-router', { apiRoutes: true }],
    [
      'expo-splash-screen',
      {
        backgroundColor: '#000000',
        image: './assets/images/splash-icon.png',
        imageWidth: 100
      }
    ],
    // Nothing is locked behind Face ID, so do not declare the permission.
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-web-browser',
    'expo-apple-authentication',
    'expo-localization'
  ],
  extra: {
    eas: {
      projectId: EAS_PROJECT_ID
    }
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true
  },
  updates: {
    url: 'https://u.expo.dev/b2d90d72-b3bf-4519-a298-bca139cf9ce9'
  },
  runtimeVersion: {
    policy: 'appVersion'
  }
})
