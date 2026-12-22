jest.mock('expo-symbols', () => ({ SymbolView: 'SymbolView' }))

jest.mock('react-native-mmkv', () => {
  const store = new Map()
  globalThis.__mmkvTestStore = store
  return {
    createMMKV: () => ({
      getString: key => store.get(key),
      set: (key, value) => store.set(key, value),
      remove: key => store.delete(key),
      delete: key => store.delete(key),
      contains: key => store.has(key),
      clearAll: () => store.clear(),
      getAllKeys: () => Array.from(store.keys())
    })
  }
})
