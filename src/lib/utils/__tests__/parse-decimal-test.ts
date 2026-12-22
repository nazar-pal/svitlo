import { parseDecimal } from '../parse-decimal'

describe('parseDecimal', () => {
  it.each([
    ['12', 12],
    ['12.5', 12.5],
    ['12,5', 12.5],
    [' 0,25 ', 0.25],
    ['12,', 12],
    ['.5', 0.5]
  ])('parses %p', (input, expected) => {
    expect(parseDecimal(input)).toBe(expected)
  })

  it.each(['', ',', '1,2,3', '12h', '-1', '1e3', 'Infinity'])(
    'rejects %p',
    input => {
      expect(parseDecimal(input)).toBeNull()
    }
  )
})
