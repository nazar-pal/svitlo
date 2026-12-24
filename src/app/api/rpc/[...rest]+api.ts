import { RPCHandler } from '@orpc/server/fetch'
import { CORSPlugin } from '@orpc/server/plugins'

import { appRouter } from '@/data/server/api/root'
import { db } from '@/data/server'
import { auth } from '@/data/server/auth'
import { describeServerError } from '@/data/server/describe-server-error'
import { env } from '@/env'

const rpcHandler = new RPCHandler(appRouter, {
  plugins: [
    new CORSPlugin({
      origin: __DEV__ ? '*' : new URL(env.BETTER_AUTH_URL!).origin,
      allowMethods: ['GET', 'POST']
    })
  ],
  clientInterceptors: [
    async options => {
      try {
        return await options.next()
      } catch (error) {
        console.error(
          `>>> RPC Error on '${options.path.join('.')}'`,
          describeServerError(error)
        )
        throw error
      }
    }
  ]
})

const handler = async (req: Request) => {
  let session
  try {
    // The cached session cookie outlives a deleted account or a sign-out by
    // minutes, so ask the database.
    session = await auth.api.getSession({
      headers: req.headers,
      query: { disableCookieCache: true }
    })
  } catch (error) {
    // Left uncaught, the host could record the session token with the error.
    // Not a 401: the app would take the session for expired.
    console.error('[rpc] session lookup failed:', describeServerError(error))
    return Response.json({ message: 'Internal server error' }, { status: 500 })
  }

  const { matched, response } = await rpcHandler.handle(req, {
    prefix: '/api/rpc',
    context: { db, session, headers: req.headers }
  })

  if (matched) return response

  return new Response('Not found', { status: 404 })
}

export { handler as GET, handler as POST, handler as OPTIONS }
