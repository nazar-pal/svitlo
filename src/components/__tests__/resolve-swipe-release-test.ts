import { resolveSwipeRelease } from '../resolve-swipe-release'

const ROW_WIDTH = 400

describe('resolveSwipeRelease', () => {
  it.each([
    ['a slow release past the full-swipe point', 260, 0, 'delete'],
    ['a fast flick further open', 100, -2000, 'delete'],
    ['a fast flick back closed', 100, 2000, 'close'],
    ['a fast flick closed from past the full-swipe point', 260, 2000, 'close'],
    ['a slow release with the button half revealed', 40, 0, 'open'],
    ['a fast flick open before the button is revealed', 60, -2000, 'open'],
    ['a slow release barely open', 20, 0, 'close']
  ])('settles %s', (_name, openWidth, velocityX, expected) => {
    expect(resolveSwipeRelease(openWidth, velocityX, ROW_WIDTH)).toBe(expected)
  })
})
