// Loaded by file name, because these tests run as iOS and an import would find
// the native storage.
function loadWebStorage(): typeof import('../storage.web') {
  let loaded: typeof import('../storage.web') | undefined
  jest.isolateModules(() => {
    loaded = jest.requireActual('../storage.web.ts')
  })
  if (!loaded) throw new Error('The web storage did not load')
  return loaded
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'localStorage')
})

it('reads back what it stored, under its own prefix', () => {
  const items = new Map<string, string>()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key)
    }
  })
  const { storage } = loadWebStorage()

  storage.set('locale', 'uk')
  expect(items.get('svitlo:locale')).toBe('uk')
  expect(storage.getString('locale')).toBe('uk')
  expect(storage.contains('locale')).toBe(true)

  storage.remove('locale')
  expect(storage.getString('locale')).toBeUndefined()
  expect(storage.contains('locale')).toBe(false)
})

it('stores nothing when the browser blocks site data', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new DOMException('Access is denied', 'SecurityError')
    }
  })
  const { storage } = loadWebStorage()

  expect(() => storage.set('locale', 'uk')).not.toThrow()
  expect(storage.getString('locale')).toBeUndefined()
  expect(storage.contains('locale')).toBe(false)
})
