import { sql } from 'drizzle-orm'

import {
  generators,
  generatorUserAssignments,
  invitations,
  maintenanceTemplates,
  organizationMembers,
  organizations
} from '@/data/client/db-schema'

import { setupMutationHarness } from './harness'
import {
  IDS,
  seedAssignment,
  seedBaseScenario,
  seedGenerator,
  seedInvitation,
  seedMaintenanceTemplate
} from './seed'

const h = setupMutationHarness()
const { createGeneratorWithMaintenance, deleteGenerator } =
  h.mutations.generators
const { removeMember, leaveOrganization } = h.mutations.members
const { acceptInvitation } = h.mutations.invitations
const { deleteOrganization } = h.mutations.organizations
const { deleteMaintenanceTemplate } = h.mutations.maintenance

const TABLES = {
  organizations,
  organization_members: organizationMembers,
  invitations,
  generators,
  generator_user_assignments: generatorUserAssignments,
  maintenance_templates: maintenanceTemplates
}

const snapshot = () =>
  Object.values(TABLES).map(table => h.db.select().from(table).all())

beforeEach(() => {
  seedBaseScenario(h.db)
  seedGenerator(h.db)
  seedAssignment(h.db)
  seedInvitation(h.db, 'outsider@test.com')
  seedMaintenanceTemplate(h.db)
})

afterEach(() => h.db.run(sql`DROP TRIGGER IF EXISTS refuse_write`))

// Each case refuses the last write of a mutation that makes several.
it.each<[string, string, keyof typeof TABLES, () => Promise<unknown>]>([
  [
    'createGeneratorWithMaintenance',
    'INSERT',
    'maintenance_templates',
    () =>
      createGeneratorWithMaintenance(
        IDS.adminUser,
        {
          organizationId: IDS.org,
          title: 'New Gen',
          model: 'Test',
          maxConsecutiveRunHours: 8,
          requiredRestHours: 4
        },
        [{ taskName: 'Oil', triggerType: 'hours', triggerHoursInterval: 100 }]
      )
  ],
  [
    'removeMember',
    'DELETE',
    'organization_members',
    () => removeMember(IDS.adminUser, IDS.membership)
  ],
  [
    'leaveOrganization',
    'DELETE',
    'generator_user_assignments',
    () => leaveOrganization(IDS.memberUser, IDS.org)
  ],
  [
    'acceptInvitation',
    'DELETE',
    'invitations',
    () =>
      acceptInvitation(IDS.outsiderUser, 'outsider@test.com', IDS.invitation)
  ],
  [
    'deleteGenerator',
    'DELETE',
    'generators',
    () => deleteGenerator(IDS.adminUser, IDS.generator)
  ],
  [
    'deleteOrganization',
    'DELETE',
    'organizations',
    () => deleteOrganization(IDS.adminUser, IDS.org)
  ]
])('%s writes nothing when a later write fails', async (_, op, table, run) => {
  const before = snapshot()
  h.db.run(
    sql.raw(
      `CREATE TEMP TRIGGER refuse_write BEFORE ${op} ON main.${table}
       BEGIN SELECT RAISE(ABORT, 'refused'); END`
    )
  )

  await expect(run()).rejects.toThrow()

  expect(snapshot()).toEqual(before)
})

it('deleteMaintenanceTemplate keeps the records when the task delete fails', async () => {
  const { seedMaintenanceRecord } = require('./seed')
  const { maintenanceRecords } = require('@/data/client/db-schema')
  seedMaintenanceRecord(h.db)
  h.db.run(
    sql.raw(
      `CREATE TEMP TRIGGER refuse_write BEFORE DELETE ON main.maintenance_templates
       BEGIN SELECT RAISE(ABORT, 'refused'); END`
    )
  )
  await expect(
    deleteMaintenanceTemplate(IDS.adminUser, IDS.template)
  ).rejects.toThrow()
  expect(h.db.select().from(maintenanceRecords).all()).toHaveLength(1)
})
