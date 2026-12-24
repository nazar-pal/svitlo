export const ACTION_WIDTH = 78
export const FULL_SWIPE_RATIO = 0.6
const FLICK_VELOCITY = 1500

type SwipeRelease = 'close' | 'open' | 'delete'

/** Where a row settles when the finger lifts. Rows only open leftwards. */
export function resolveSwipeRelease(
  openWidth: number,
  velocityX: number,
  rowWidth: number
): SwipeRelease {
  'worklet'
  if (velocityX > FLICK_VELOCITY) return 'close'
  if (openWidth >= rowWidth * FULL_SWIPE_RATIO) return 'delete'
  if (velocityX < -FLICK_VELOCITY && openWidth > ACTION_WIDTH) return 'delete'
  return openWidth >= ACTION_WIDTH / 2 ? 'open' : 'close'
}
