export type StartupPhase =
  | 'cold-start'
  | 'unauthenticated'
  | 'initializing-db'
  | 'db-failed'
  | 'first-sync'
  | 'ready'

// A rejected open stays rejected until the app restarts; a slow one may still
// finish.
export type InitFailure = 'open-failed' | 'timed-out'

export interface StartupState {
  phase: StartupPhase
  splashHidden: boolean
  failure: InitFailure | null
}

type Action =
  | { type: 'INIT_REQUESTED' }
  | { type: 'INIT_SUCCEEDED' }
  | { type: 'INIT_FAILED'; failure: InitFailure }
  | { type: 'SYNC_COMPLETED' }
  | { type: 'IDENTITY_LOST' }
  | { type: 'RETRY' }

export const initialState: StartupState = {
  phase: 'cold-start',
  splashHidden: false,
  failure: null
}

export function projectPhase(phase: StartupPhase): StartupState {
  switch (phase) {
    case 'cold-start':
    case 'initializing-db':
      return { phase, splashHidden: false, failure: null }
    // Splash hides as soon as PowerSync is initialized so the user sees
    // InitialSyncScreen progress on first launch and the home transition on
    // subsequent launches.
    case 'first-sync':
    case 'unauthenticated':
    case 'db-failed':
    case 'ready':
      return { phase, splashHidden: true, failure: null }
    default:
      throw new Error(`unhandled startup phase: ${phase satisfies never}`)
  }
}

export function reduce(state: StartupState, action: Action): StartupState {
  switch (action.type) {
    case 'INIT_REQUESTED':
      if (
        state.phase === 'cold-start' ||
        state.phase === 'unauthenticated' ||
        state.phase === 'db-failed'
      )
        return projectPhase('initializing-db')
      return state

    case 'INIT_SUCCEEDED':
      if (state.phase === 'initializing-db') return projectPhase('first-sync')
      return state

    case 'INIT_FAILED':
      if (state.phase === 'initializing-db')
        return { ...projectPhase('db-failed'), failure: action.failure }
      return state

    case 'SYNC_COMPLETED':
      if (state.phase === 'first-sync') return projectPhase('ready')
      return state

    case 'IDENTITY_LOST':
      // Can happen in any phase: an app start with nobody signed in, sign-out,
      // account deletion, or a session whose profile has no name yet. An expired
      // session alone keeps its identity and does not end up here.
      if (state.phase === 'unauthenticated') return state
      return projectPhase('unauthenticated')

    case 'RETRY':
      if (state.phase === 'db-failed') return projectPhase('initializing-db')
      return state

    default:
      throw new Error(
        `unhandled action: ${JSON.stringify(action satisfies never)}`
      )
  }
}
