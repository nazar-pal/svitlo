import type { TextProps } from 'react-native'
import UniwindText from 'uniwind/components/Text'

/**
 * Replaces the `Text` of `react-native` in the iOS bundle (metro.config.js).
 *
 * Uniwind Pro 1.10.2 renders plain strings with the native text component and
 * leaves out `accessible`, which the `Text` of React Native turns on for iOS.
 * VoiceOver then skips every text outside an accessible parent. Remove this
 * file once Uniwind sets the default itself.
 */
export function Text(props: TextProps) {
  return <UniwindText {...props} accessible={props.accessible !== false} />
}
