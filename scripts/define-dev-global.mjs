// The Better Auth CLI loads src/data/server/auth.ts outside Metro, which
// normally defines this global. `true`, because development needs no
// BETTER_AUTH_URL.
globalThis.__DEV__ = true
