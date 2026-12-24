# Svitlo

**Svitlo** (Ukrainian: "світло" — _light / electricity_) is an offline-first iOS app for tracking power generator runtime, scheduling maintenance with AI, and coordinating generators across teams — built for people who depend on generators when the grid goes down.

> **[PowerSync AI Hackathon](https://www.powersync.com/blog/powersync-ai-hackathon-8k-in-prizes) submission** — competing for Best Neon Project, Best Mastra AI Project, and Best Local-First Submission.

<p align="center">
  <img src="assets/images/landing/app-home-dark.webp" width="200" alt="Home screen" />
  &nbsp;&nbsp;
  <img src="assets/images/landing/app-home-running-dark.webp" width="200" alt="Generator running" />
  &nbsp;&nbsp;
  <img src="assets/images/landing/app-members-dark.webp" width="200" alt="Team members" />
</p>

<p align="center">
  <a href="https://youtu.be/3goWDzY37dE">
    <img src="https://img.youtube.com/vi/3goWDzY37dE/maxresdefault.jpg" width="600" alt="Watch the demo on YouTube" />
  </a>
  <br />
  <a href="https://youtu.be/3goWDzY37dE">Watch the demo on YouTube</a>
</p>

**Website:** [svitlo.expo.app](https://svitlo.expo.app)

---

## The Problem

Since Russia's attacks on Ukraine's energy infrastructure, millions of Ukrainians rely on portable generators to power homes, businesses, hospitals, and schools during rolling blackouts that can last 10+ hours a day. The same reality applies to construction sites, farms, and off-grid communities worldwide.

Yet generator maintenance is universally tracked with pen and paper — or not at all. People miss oil changes, don't know their generator's total runtime, and have no way to coordinate refueling across a team. When maintenance gets neglected, generators fail at the worst possible moment: during a blackout.

**Svitlo exists because knowing when your generator needs oil shouldn't require cell service.**

## What Svitlo Does

- **One-tap session tracking** — start/stop the generator, automatic hour logging
- **AI-suggested maintenance plans** — enter your generator model and a Mastra AI agent searches the web for its maintenance schedule (oil changes, filter replacements, spark plug swaps) and suggests a plan to review
- **Maintenance tracking** — tracks hours-based, calendar-based, and whichever-comes-first intervals with overdue/due-soon/upcoming urgency levels
- **Generator health modeling** — monitors consecutive run hours, recommends rest periods, shows an in-app warning at a configurable threshold with a real-time state machine (Available → Running → Resting)
- **Team coordination** — organizations with admin/member roles, email invitations, per-generator user assignments
- **Offline-first** — everyday work (runs, maintenance, team changes) needs no internet; data syncs in both directions when connectivity returns. Signing in, AI suggestions and account deletion need a connection

The app shows due and overdue maintenance on screen. It does not send notifications.

---

## How PowerSync Powers Svitlo

PowerSync is the backbone of Svitlo's offline-first architecture — not a thin persistence layer, but the system that makes the app genuinely usable without connectivity.

### Bidirectional Sync with Instant Local Writes

All reads and writes hit a **local SQLite database** (OP-SQLite) on the device. PowerSync syncs changes bidirectionally to Neon Postgres in the background. Users never wait for a network round-trip — starting a generator, logging maintenance, or inviting a team member all happen instantly against the local database and sync when possible.

### Sync Streams with Priority-Based Download Ordering

Svitlo defines **6 named Sync Streams** (`powersync/sync-config.yaml`). Priorities make the initial sync deliver parent rows first:

| Priority    | Streams                             | Purpose                                                                       |
| ----------- | ----------------------------------- | ----------------------------------------------------------------------------- |
| 1 (first)   | `user_data`, `organization_data`    | Identity, organizations, members and invitations, which other data depends on |
| 2           | `generator_data`, `assignment_data` | Generators and who may operate them                                           |
| 3 (default) | `generator_detail_data`             | Runs, maintenance templates and maintenance records                           |
| 3 (default) | `peer_users`                        | Names of people in the same organizations                                     |

Each stream uses **parameterized SQL WITH clauses** to compute user context (admin orgs, member orgs, assigned generators) once, then efficiently filters all joins against that context. For example, org admins see all generators in their organizations, while regular members only see generators they're assigned to — all enforced at the sync layer.

### Upload Queue with Permanent and Temporary Failures

The server gives every uploaded write one of two outcomes:

- **Permanent failure** — a business rule, an invalid value, or a PostgreSQL data, constraint, size limit or trigger error (SQLSTATE class 22, class 23, class 54, `P0001`). The write is removed from the queue and the rejection is shown to the user
- **Temporary failure** — the network, the server or the database is unavailable. The write stays in the queue and PowerSync retries it

This prevents a single bad write from permanently stalling the entire upload queue — critical for offline-first apps where operations can queue up for hours — without dropping valid writes during an outage. Every write is safe to replay.

### Multi-User Real-Time Sync

When teams share generators, PowerSync keeps every member's local database consistent. One person starts a generator, another sees the running status update — even if they were offline when it happened. If two people log overlapping runs, both are kept and the overlap is counted once. Session history, maintenance records, and member changes all flow through the same sync pipeline with row-level authorization.

### Initial Sync Gate with Progress

On first launch, Svitlo shows download progress as a percentage (`downloadedFraction`) while PowerSync streams data in priority order. After 15 seconds, a sign-out button appears in case of connection issues. Once `hasSynced` flips to true (persisted in SQLite), the gate never shows again — even across app restarts.

---

## AI-Powered Maintenance with Mastra

Svitlo uses [**Mastra**](https://mastra.ai) to run an AI agent that suggests maintenance plans. This isn't a simple prompt-and-response — it's an agent with tool access that researches real maintenance data.

### The Agent

```
Agent: "Maintenance Researcher"
Model: Google Gemini (via @ai-sdk/google, see src/data/server/ai/maintenance-agent.ts)
Tool:  Google Search — searches the web for maintenance information
```

The agent is configured as a power generator maintenance expert. Given a generator's make and model, it:

1. **Searches the web** for the manufacturer's official maintenance manual using the `googleSearch` tool
2. **Extracts structured maintenance schedules** — oil change intervals, filter replacements, spark plug service, cooldown requirements
3. **Returns validated JSON** matching a strict Zod schema with task names, trigger types, hour/calendar intervals, and source URLs
4. **Determines safe operating limits** — max consecutive run hours and required cooldown periods based on real manufacturer data
5. **Supports localization** — returns maintenance task names in Ukrainian or English based on user locale, while always searching in English for better results

### Structured Output with Zod Validation

The agent uses Mastra's `structuredOutput`. The response is validated against a Zod schema that enforces trigger type consistency:

- `hours` trigger → requires `triggerHoursInterval`
- `calendar` trigger → requires `triggerCalendarDays`
- `whichever_first` → requires both intervals

### Repair & Fallback

AI responses don't always match the schema perfectly. Svitlo's `repairTasks()` function fixes common issues, such as a missing interval or a trigger type that does not match its fields, and clears the interval the trigger type does not use. The repaired plan is then checked against the strict schema.

When the AI finds nothing about a model, the app offers a generic template with conservative defaults and labels it as generic. When the AI cannot answer (not configured, failed, or over the overall daily limit), the app says so and offers a built-in generic template. When no plan comes back at all (for example, the user is offline or over their own daily limit), the app shows an error, and the user can fill in the plan by hand.

### Privacy and Cost Limits

- Before the first use, the app asks for permission to send the generator model and description to Google Gemini
- Requests are limited per user and overall, per day
- In development the server never calls Google unless `AI_ALLOW_PAID_CALLS=true`

### End-to-End Flow

```
User enters generator model → RPC call (ORPC, protected by session auth)
→ Mastra agent generates with Gemini + Google Search tool
→ repairTasks() fixes edge cases → Zod schema validation
→ Response sent to client → user reviews and applies
→ createGeneratorWithMaintenance() writes to local SQLite in one transaction
→ PowerSync syncs generator + maintenance templates to Neon Postgres
```

---

## Neon as the Server-Side Foundation

[**Neon**](https://neon.tech) Postgres is the authoritative backend database — the source of truth that PowerSync replicates from and the enforcement layer for all business rules.

### Serverless HTTP Driver

Svitlo uses Neon's **serverless HTTP driver** (`@neondatabase/serverless`) for edge-compatible, connection-pooled database access. No persistent TCP connections — every query is a stateless HTTP request, ideal for serverless API routes on EAS Hosting:

```typescript
import { neon } from '@neondatabase/serverless'
const client = neon(env.DATABASE_URL)
export const db = drizzle({ client, schema })
```

### Schema with Business Logic in the Database

Neon hosts the tables of the auth, organizations, generators, and maintenance domains. Beyond standard schema, Svitlo pushes business logic into PostgreSQL itself:

**Check constraints** enforce data integrity at the row level:

- Generator `maxConsecutiveRunHours > 0`, `requiredRestHours > 0`, `runWarningThresholdPct` between 1-100
- Maintenance template `triggerHoursInterval > 0`, `triggerCalendarDays > 0`, and the interval fields that `triggerType` requires (e.g., `whichever_first` needs both)
- A run cannot stop before it started
- Non-empty strings for names, emails, task names

**A trigger function** enforces a rule that a CHECK constraint cannot express: `validate_org_admin_immutable()` prevents `adminUserId` from being changed after organization creation and raises `P0001`.

**Foreign key strategies** are deliberate:

- **CASCADE** for ownership (deleting an org cascades to its generators, members, invitations)
- **RESTRICT** on `organizations.adminUserId` (prevents deleting a user who owns an org; account deletion removes their orgs first)
- **NO ACTION** on session/record user attribution (preserves audit trail even if the user leaves)

**Unique partial index** enforces one active session per generator:

```sql
CREATE UNIQUE INDEX ON generator_sessions (generator_id) WHERE stopped_at IS NULL;
```

### 3-Layer Validation Architecture

Neon is the final enforcement layer in a 3-layer validation stack designed for offline-first correctness:

1. **Client Zod schemas** — field-level constraints, immediate UX feedback (runs offline)
2. **Client mutations** — authorization checks, FK existence, cross-table business rules (runs offline)
3. **Neon PostgreSQL constraints + triggers** — final safety net, enforced even if client validation is bypassed or has a bug

Redundancy is intentional: the client validates for responsiveness, the server enforces for security.

### PowerSync Replication

PowerSync connects to Neon via PostgreSQL replication protocol (`sslmode: verify-full`) and streams changes through the sync streams with row-level SQL filtering — effectively implementing row-level security at the sync layer rather than in Postgres directly. This means each user's device only receives the rows they're authorized to see.

---

## Architecture

```
┌─────────────────────┐       ┌──────────────┐       ┌──────────────┐
│   iOS App (Expo)    │       │  PowerSync   │       │    Neon      │
│                     │◄─────►│    Cloud     │◄─────►│  Postgres    │
│  OP-SQLite (local)  │ sync  │  6 streams   │  repl │  Constraints │
│  Drizzle queries    │       │  3 priorities│       │  + trigger   │
└─────────────────────┘       └──────────────┘       └──────────────┘
                                                            ▲
                                                            │ HTTP (serverless)
                                                     ┌──────┴───────┐
                                                     │  EAS Hosting │
                                                     │  Expo API    │
                                                     │  ORPC routes │
                                                     │  Better Auth │
                                                     │  Mastra AI   │
                                                     └──────────────┘
```

### Generator Status State Machine

Svitlo computes generator status in real-time by walking session history locally:

- **Available** → ready to start
- **Running** → active session, tracking consecutive hours, warning at configurable threshold
- **Resting** → recommended cooldown after extended run, countdown to availability

No polling. No server calls. Pure local computation from synced session data.

## Tech Stack

| Layer      | Technology                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| Framework  | [Expo](https://expo.dev) (SDK 58) + [Expo Router](https://docs.expo.dev/router/introduction/)                             |
| Language   | TypeScript                                                                                                                |
| UI         | [HeroUI Native](https://herouinative.com) + [Tailwind CSS v4](https://tailwindcss.com) via [Uniwind](https://uniwind.dev) |
| Local DB   | [OP-SQLite](https://github.com/OP-Engineering/op-sqlite)                                                                  |
| Sync       | [PowerSync](https://www.powersync.com) Cloud (Sync Streams, edition 3)                                                    |
| Server DB  | [Neon](https://neon.tech) Serverless Postgres + [Drizzle ORM](https://orm.drizzle.team)                                   |
| Auth       | [Better Auth](https://www.better-auth.com) (Apple Sign In)                                                                |
| AI         | [Mastra](https://mastra.ai) agent + [Google Gemini](https://ai.google.dev) with Google Search tool                        |
| API        | [ORPC](https://orpc.dev) (end-to-end type-safe RPC)                                                                       |
| Validation | [Zod](https://zod.dev) (client + AI output + server)                                                                      |
| Hosting    | [EAS Hosting](https://docs.expo.dev/eas/) (website and API routes)                                                        |
| i18n       | English & Ukrainian                                                                                                       |

## Data Model

```
Organizations
├── Members (admin / member roles)
├── Invitations (email-based, with inviter attribution)
└── Generators
    ├── Sessions (start/stop logs with user attribution)
    ├── Maintenance Templates (AI-generated or manual)
    │   └── Maintenance Records (completed work with performer attribution)
    └── User Assignments (who can operate this generator)
```

Key constraints enforced at the database level:

- One active session per generator (unique partial index prevents double-starts)
- Run and maintenance record authors preserved even if the user leaves the org (NO ACTION FK)
- Organization admin cannot be changed after creation (trigger-enforced immutability)
- Trigger type/interval field consistency (CHECK constraint)

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) and Node.js (version in `.nvmrc`)
- [Xcode](https://developer.apple.com/xcode/) (iOS builds)
- A [Neon](https://neon.tech) Postgres database
- A [PowerSync](https://www.powersync.com) Cloud instance
- A [Uniwind Pro](https://uniwind.dev/pricing) license

### Setup

```bash
bunx uniwind-pro     # sign in once per machine, the install below needs it
bun install
cp .env.example .env.local
# Fill in DATABASE_URL, BETTER_AUTH_SECRET, POWERSYNC_URL, POWERSYNC_PRIVATE_KEY

bun run db:migrate   # applies the migrations to the database in DATABASE_URL
bun run ios          # builds and installs the development app
bun run dev          # starts the dev server
```

### Environment Variables

`.env.example` describes each variable in detail.

#### Always Required

| Variable                | Description                                       |
| ----------------------- | ------------------------------------------------- |
| `DATABASE_URL`          | Neon pooled Postgres connection string            |
| `BETTER_AUTH_SECRET`    | Auth token signing secret (`bun run auth:secret`) |
| `POWERSYNC_URL`         | PowerSync Cloud instance URL                      |
| `POWERSYNC_PRIVATE_KEY` | HMAC-SHA256 secret for PowerSync JWTs             |

#### Preview & Production

| Variable                  | Description                         |
| ------------------------- | ----------------------------------- |
| `BETTER_AUTH_URL`         | Public URL for the auth server      |
| `EXPO_PUBLIC_API_URL`     | Public API origin for native builds |
| `EXPO_PUBLIC_APP_VARIANT` | `preview` or `production`           |

#### Optional

A missing optional variable turns off only its feature.

| Variable                                             | Feature                                                                                                  |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GOOGLE_GENERATIVE_AI_API_KEY`                       | AI suggestions                                                                                           |
| `RESEND_API_KEY`, `RESEND_WAITLIST_SEGMENT_ID`       | Website waitlist                                                                                         |
| `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` | Revoking the Apple sign-in token when an account is deleted                                              |
| `AI_ALLOW_PAID_CALLS`                                | Development only: `true` lets the dev server call Google                                                 |
| `AI_STUB_URL`                                        | Development only: sends AI requests to a local stub instead (`bun run ai:stub`, `http://localhost:8790`) |

Deploying `powersync/service.yaml` also needs `POWERSYNC_JWK_K`, the base64url form of `POWERSYNC_PRIVATE_KEY`. The app and the API never read it. The comment in that file has the conversion command and a check to make first: a key that the live instance does not know stops sync for every user.

## Project Structure

```
src/
├── app/                    # Expo Router file-based routes
│   ├── (auth)/             # Sign-in screens
│   ├── (protected)/        # Authenticated app (tabs, generators, organizations)
│   ├── (web)/              # Web-only (landing page, privacy policy)
│   └── api/                # API routes (auth, ORPC, waitlist)
├── components/             # Shared UI components
├── data/
│   ├── client/             # PowerSync schema, queries, mutations
│   ├── shared/             # Validation, authorization and business rules used by client and server
│   └── server/             # Drizzle schema, migrations, auth, AI agent, ORPC
├── lib/
│   ├── auth/               # Auth client, Apple Sign In, offline identity
│   ├── generator/          # Status computation engine (state machine)
│   ├── maintenance/        # Due date calculation (hours + calendar)
│   └── powersync/          # Connector, database, sync configuration, rejections
└── screens/                # Screen components
```

## Scripts

| Script                     | Description                                  |
| -------------------------- | -------------------------------------------- |
| `bun run dev`              | Start Expo dev server                        |
| `bun run ios`              | Run on iOS simulator                         |
| `bun run build:web`        | Export the website and API routes            |
| `bun run format:check`     | Prettier check                               |
| `bun run lint`             | ESLint                                       |
| `bun run typecheck`        | TypeScript type checking                     |
| `bun run lint:unused`      | Unused files, exports and dependencies       |
| `bun run test`             | Run all tests                                |
| `bun run test:unit`        | Unit tests only                              |
| `bun run test:integration` | Integration tests (in-memory databases) only |
| `bun run e2e`              | End-to-end tests, see `.maestro/README.md`   |

On every pull request, GitHub Actions runs the format, lint, type, unused-code, unit and integration checks, verifies that generated files are current, and runs Expo Doctor and the web and iOS exports (`.github/workflows/ci.yml`). The end-to-end tests run locally only.

`uniwind` in `package.json` is an alias for `uniwind-pro`, whose install script downloads the licensed package. On a developer's machine it uses the session of `bunx uniwind-pro`, which lasts 180 days. GitHub Actions and EAS Build need the token of a Uniwind CI/CD license as the secret `UNIWIND_AUTH_TOKEN`. Bun runs the script only because `trustedDependencies` lists the package by its real name, `uniwind-pro`; the alias has no effect there. That list replaces Bun's built-in one, so it also names the other packages whose scripts have to run. Uniwind Pro contains native code: after an upgrade, build the app again (`bun run ios`).

The `react-native-screens` patch in `patches/` keeps the swipe-back gesture from blocking horizontal swipes on root screens. Expo links a precompiled copy of that package by default, so `expo.autolinking.ios.buildFromSource` in `package.json` must list it for the patch to take effect. Remove both together.

## License

MIT
