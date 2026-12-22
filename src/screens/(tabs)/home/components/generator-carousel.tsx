import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useSharedValue
} from 'react-native-reanimated'
import { SafeAreaView } from 'react-native-screens/experimental'
import { scheduleOnRN } from 'react-native-worklets'
import { Stack, useIsFocused } from 'expo-router'

import { AnimatedHeaderTitle } from './animated-header-title'
import { HeroCard, type HeroCardItem } from './hero-card'
import { HomeActionsMenu } from './home-actions-menu'
import { PageIndicator } from './page-indicator'

interface GeneratorCarouselProps {
  items: HeroCardItem[]
  initialGeneratorId: string | undefined
  onSelect: (generatorId: string) => void
  userId: string
  admin: boolean
}

/**
 * One page per generator. Pages are tracked by position, so the parent must
 * remount this (via `key`) when the generators or their order change.
 */
export function GeneratorCarousel({
  items,
  initialGeneratorId,
  onSelect,
  userId,
  admin
}: GeneratorCarouselProps) {
  const { width: screenWidth } = useWindowDimensions()
  const isFocused = useIsFocused()

  const count = items.length
  const looped = count > 1
  const loopedItems = looped ? [...items, ...items, ...items] : items
  // Scrolling always settles back into the middle copy.
  const loopOffset = looped ? count : 0

  const [initialPage] = useState(() =>
    Math.max(
      0,
      items.findIndex(item => item.generator.id === initialGeneratorId)
    )
  )
  const [currentIndex, setCurrentIndex] = useState(initialPage)
  const [dragCount, setDragCount] = useState(0)

  const flatListRef = useAnimatedRef<Animated.FlatList<HeroCardItem>>()
  const scrollX = useSharedValue(initialPage * screenWidth)

  const handleDragStart = () => setDragCount(n => n + 1)

  const handleSettle = (index: number) => {
    if (index === currentIndex) return
    setCurrentIndex(index)
    onSelect(items[index].generator.id)
  }

  const scrollHandler = useAnimatedScrollHandler({
    onBeginDrag: () => {
      scheduleOnRN(handleDragStart)
    },
    onScroll: e => {
      scrollX.value = looped
        ? e.contentOffset.x % (count * screenWidth)
        : e.contentOffset.x
    },
    onMomentumEnd: e => {
      const flatIndex = Math.round(e.contentOffset.x / screenWidth)
      const realIndex = looped ? flatIndex % count : flatIndex
      scheduleOnRN(handleSettle, realIndex)
      if (looped && (flatIndex < count || flatIndex >= count * 2))
        scrollTo(flatListRef, (realIndex + count) * screenWidth, 0, false)
    }
  })

  const { generator } = items[currentIndex]

  return (
    <>
      <Stack.Screen
        options={{
          title: generator.title,
          headerLargeTitleEnabled: false,
          // Options merge across renders, so one page must clear the old title.
          headerTitle: looped
            ? () => (
                <AnimatedHeaderTitle
                  titles={items.map(item => item.generator.title)}
                  count={count}
                  scrollX={scrollX}
                  pageWidth={screenWidth}
                />
              )
            : undefined,
          headerRight: () => (
            <HomeActionsMenu
              userId={userId}
              admin={admin}
              generator={generator}
            />
          )
        }}
      />

      <SafeAreaView
        testID="home-screen"
        edges={{ top: true, bottom: true }}
        className="bg-background flex-1"
      >
        <Animated.FlatList
          testID="home-carousel"
          ref={flatListRef}
          data={loopedItems}
          keyExtractor={(item, index) => `${item.generator.id}-${index}`}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          bounces={!looped}
          initialScrollIndex={loopOffset + initialPage}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          getItemLayout={(_, index) => ({
            length: screenWidth,
            offset: screenWidth * index,
            index
          })}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          extraData={`${currentIndex}:${isFocused}:${dragCount}`}
          removeClippedSubviews
          initialNumToRender={3}
          maxToRenderPerBatch={2}
          renderItem={({ item, index }) => {
            const isCurrent = index === loopOffset + currentIndex
            return (
              <View style={{ width: screenWidth, flex: 1 }}>
                <HeroCard
                  item={item}
                  userId={userId}
                  isCurrent={isCurrent}
                  isActive={isCurrent && isFocused}
                  clockSampleKey={String(dragCount)}
                />
              </View>
            )
          }}
        />

        <PageIndicator
          count={count}
          scrollX={scrollX}
          pageWidth={screenWidth}
          statuses={items.map(item => item.statusInfo.status)}
        />
      </SafeAreaView>
    </>
  )
}
