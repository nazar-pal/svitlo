import { useState } from 'react'
import { Platform, Pressable, View } from 'react-native'
import {
  GestureDetector,
  usePanGesture,
  useSimultaneousGestures,
  useTapGesture
} from 'react-native-gesture-handler'
import { SymbolView } from 'expo-symbols'
import { useThemeColor } from 'heroui-native'
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring
} from 'react-native-reanimated'

import { impactLight, impactMedium, notifySuccess } from '@/lib/haptics'
import { useTranslation } from '@/lib/i18n'
import { scheduleOnRN } from 'react-native-worklets'

import {
  ACTION_WIDTH,
  FULL_SWIPE_RATIO,
  resolveSwipeRelease
} from './resolve-swipe-release'

const BUTTON_SIZE = 54
const BUTTON_RADIUS = 14

const SNAP_SPRING = { damping: 20, stiffness: 200, mass: 0.8 }
const CLOSE_SPRING = {
  damping: 22,
  stiffness: 250,
  mass: 0.7,
  overshootClamping: true
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

export interface SwipeableRowRef {
  close: () => void
}

interface SwipeableRowProps {
  children: React.ReactNode
  /** Rows without it are not swipeable. */
  onDelete?: () => void
  /** Same action as tapping the row's content, for VoiceOver. */
  onPress?: () => void
  accessibilityLabel?: string
  openRowRef?: React.MutableRefObject<SwipeableRowRef | null>
}

export function SwipeableRow({
  children,
  onDelete,
  onPress,
  accessibilityLabel,
  openRowRef
}: SwipeableRowProps) {
  const { t } = useTranslation()
  const dangerForeground = useThemeColor('danger-foreground')
  const translateX = useSharedValue(0)
  const rowWidth = useSharedValue(0)
  const rowHeight = useSharedValue(0)
  const contextX = useSharedValue(0)
  const hasTriggeredRevealHaptic = useSharedValue(false)
  const hasTriggeredFullSwipeHaptic = useSharedValue(false)
  const [isOpen, setIsOpen] = useState(false)

  const fireRevealHaptic = () => impactMedium()
  const fireFullSwipeHaptic = () => notifySuccess()
  const fireDeletePressHaptic = () => impactLight()

  // Only touches values that are stable for the row's lifetime, so the handle
  // registered with sibling rows can be created once.
  const [handle] = useState<SwipeableRowRef>(() => ({
    close: () => {
      translateX.set(withSpring(0, CLOSE_SPRING))
      setIsOpen(false)
    }
  }))

  const releaseOpenRow = () => {
    if (openRowRef?.current === handle) openRowRef.current = null
  }

  const close = () => {
    handle.close()
    releaseOpenRow()
  }

  const performDelete = () => {
    translateX.set(
      withSpring(-rowWidth.get(), CLOSE_SPRING, finished => {
        if (finished) {
          if (onDelete) scheduleOnRN(onDelete)
          translateX.set(withSpring(0, CLOSE_SPRING))
        }
      })
    )
    setIsOpen(false)
    releaseOpenRow()
  }

  const closeOtherOpenRow = () => {
    if (openRowRef?.current && openRowRef.current !== handle)
      openRowRef.current.close()
  }

  const registerOpen = () => {
    closeOtherOpenRow()
    setIsOpen(true)
    if (openRowRef) openRowRef.current = handle
  }

  const tapToClose = useTapGesture({
    enabled: isOpen,
    onActivate: () => {
      scheduleOnRN(close)
    }
  })

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-5, 5],
    onActivate: () => {
      contextX.set(translateX.get())
      hasTriggeredRevealHaptic.set(false)
      hasTriggeredFullSwipeHaptic.set(false)
      scheduleOnRN(closeOtherOpenRow)
    },
    onUpdate: event => {
      const next = contextX.get() + event.translationX
      translateX.set(Math.min(0, next))

      const absX = Math.abs(translateX.get())
      const fullSwipeThreshold = rowWidth.get() * FULL_SWIPE_RATIO

      if (absX >= ACTION_WIDTH && !hasTriggeredRevealHaptic.get()) {
        hasTriggeredRevealHaptic.set(true)
        scheduleOnRN(fireRevealHaptic)
      }

      if (absX >= fullSwipeThreshold && !hasTriggeredFullSwipeHaptic.get()) {
        hasTriggeredFullSwipeHaptic.set(true)
        scheduleOnRN(fireFullSwipeHaptic)
      } else if (
        absX < fullSwipeThreshold &&
        hasTriggeredFullSwipeHaptic.get()
      ) {
        hasTriggeredFullSwipeHaptic.set(false)
      }
    },
    onDeactivate: event => {
      const release = resolveSwipeRelease(
        Math.abs(translateX.get()),
        event.velocityX,
        rowWidth.get()
      )

      if (release === 'delete') {
        translateX.set(
          withSpring(
            -rowWidth.get(),
            { ...CLOSE_SPRING, velocity: event.velocityX },
            finished => {
              if (finished) scheduleOnRN(performDelete)
            }
          )
        )
        return
      }

      if (release === 'open') {
        translateX.set(
          withSpring(-ACTION_WIDTH, {
            ...SNAP_SPRING,
            velocity: event.velocityX
          })
        )

        scheduleOnRN(registerOpen)
      } else {
        translateX.set(
          withSpring(0, {
            ...CLOSE_SPRING,
            velocity: event.velocityX
          })
        )

        if (contextX.get() < 0) scheduleOnRN(close)
      }
    }
  })
  const gesture = useSimultaneousGestures(pan, tapToClose)

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }]
  }))

  const actionStyle = useAnimatedStyle(() => ({
    width: Math.abs(translateX.get())
  }))

  const buttonStyle = useAnimatedStyle(() => {
    const absX = Math.abs(translateX.get())
    const fullSwipeThreshold = rowWidth.get() * FULL_SWIPE_RATIO

    const progress = interpolate(
      absX,
      [ACTION_WIDTH, fullSwipeThreshold],
      [0, 1],
      'clamp'
    )

    return {
      width: interpolate(progress, [0, 1], [BUTTON_SIZE, absX]),
      height: interpolate(progress, [0, 1], [BUTTON_SIZE, rowHeight.get()]),
      borderRadius: interpolate(progress, [0, 1], [BUTTON_RADIUS, 0])
    }
  })

  if (!onDelete || Platform.OS === 'web') return <>{children}</>

  return (
    <View
      className="overflow-hidden"
      onLayout={event => {
        rowWidth.set(event.nativeEvent.layout.width)
        rowHeight.set(event.nativeEvent.layout.height)
      }}
    >
      <Animated.View
        className="absolute top-0 right-0 bottom-0 items-center justify-center"
        style={actionStyle}
        accessibilityElementsHidden={!isOpen}
      >
        <AnimatedPressable
          onPress={() => {
            fireDeletePressHaptic()
            performDelete()
          }}
          accessibilityLabel={t('common.delete')}
          accessibilityRole="button"
          className="bg-danger items-center justify-center"
          style={buttonStyle}
        >
          <SymbolView
            name="trash.fill"
            size={22}
            tintColor={dangerForeground}
          />
        </AnimatedPressable>
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View
          className="bg-background"
          style={contentStyle}
          pointerEvents={isOpen ? 'box-only' : 'auto'}
          // VoiceOver users cannot swipe the row open, so the whole row is one
          // element that carries delete as a custom action.
          accessible
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityActions={[{ name: 'delete', label: t('common.delete') }]}
          onAccessibilityAction={event => {
            if (event.nativeEvent.actionName === 'delete') onDelete()
          }}
          onAccessibilityTap={onPress}
        >
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  )
}
