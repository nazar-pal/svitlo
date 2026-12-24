const { getDefaultConfig } = require('expo/metro-config')
const { withUniwindConfig } = require('uniwind/metro')

const config = getDefaultConfig(__dirname)

const nativeOnlyPackages = [
  '@op-engineering/op-sqlite',
  '@powersync/react-native',
  'react-native-mmkv',
  '@expo/ui/swift-ui',
  'expo-symbols'
]

const previousResolver = config.resolver.resolveRequest

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (
    platform === 'web' &&
    nativeOnlyPackages.some(pkg => moduleName.startsWith(pkg))
  )
    return { type: 'empty' }

  // Uniwind's own `Text` is silent for VoiceOver; the replacement explains why.
  if (
    platform === 'ios' &&
    moduleName === './native/Text' &&
    context.originModulePath.endsWith('/uniwind/src/components/index.ts')
  )
    return {
      type: 'sourceFile',
      filePath: require.resolve('./src/components/accessible-text.tsx')
    }

  if (previousResolver) return previousResolver(context, moduleName, platform)
  return context.resolveRequest(context, moduleName, platform)
}

module.exports = withUniwindConfig(config, {
  cssEntryFile: './src/global.css'
})
