interface Storage {
  getString(key: string): string | undefined
  set(key: string, value: string | boolean | number): void
  remove(key: string): void
  contains(key: string): boolean
}

const PREFIX = 'svitlo:'

// A browser that blocks site data throws when localStorage is read, also
// inside typeof.
function canUseLocalStorage() {
  try {
    return (
      typeof localStorage !== 'undefined' &&
      typeof localStorage.getItem === 'function'
    )
  } catch {
    return false
  }
}

const hasLocalStorage = canUseLocalStorage()

export const storage: Storage = {
  getString(key) {
    if (!hasLocalStorage) return undefined
    const value = localStorage.getItem(PREFIX + key)
    return value ?? undefined
  },
  set(key, value) {
    if (!hasLocalStorage) return
    localStorage.setItem(PREFIX + key, String(value))
  },
  remove(key) {
    if (!hasLocalStorage) return
    localStorage.removeItem(PREFIX + key)
  },
  contains(key) {
    if (!hasLocalStorage) return false
    return localStorage.getItem(PREFIX + key) !== null
  }
}
