import { os } from '@orpc/server'

import { db } from '@/data/server'
import { auth } from '@/data/server/auth'

interface Context {
  db: typeof db
  session: Awaited<ReturnType<typeof auth.api.getSession>>
  headers: Headers
}

export const protectedProcedure = os
  .$context<Context>()
  .errors({
    UNAUTHORIZED: { message: 'Authentication required' }
  })
  .use(({ context, next, errors }) => {
    if (!context.session) throw errors.UNAUTHORIZED()
    return next({ context: { session: context.session } })
  })
