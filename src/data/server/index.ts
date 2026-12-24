import { neon, neonConfig } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'

import { env } from '@/env'
import * as schema from './db-schema'

// Resolves to 127.0.0.1; used by the containers in e2e/backend.
const LOCAL_PROXY_HOST = 'db.localtest.me'

if (new URL(env.DATABASE_URL).hostname === LOCAL_PROXY_HOST)
  neonConfig.fetchEndpoint = `http://${LOCAL_PROXY_HOST}:4444/sql`

const client = neon(env.DATABASE_URL)

export const db = drizzle({ client, schema })
