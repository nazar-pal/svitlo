import { storage } from '@/lib/storage'

import { createSyncOutbox } from '../sync-outbox'

const rejection = (id: string) => ({
  table: 'generators',
  op: 'insert' as const,
  id,
  reason: 'NOT_MEMBER_OF_ORG',
  item: 'Honda'
})

describe('createSyncOutbox', () => {
  it('restores rejections after a restart', () => {
    createSyncOutbox({ now: () => 1 }).recordRejection(rejection('g1'))

    expect(createSyncOutbox().getRejections()).toEqual([
      { ...rejection('g1'), timestamp: 1 }
    ])
  })

  it('clear() also forgets the stored rejections', () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejection('g1'))
    outbox.clear()

    expect(outbox.getRejections()).toEqual([])
    expect(createSyncOutbox().getRejections()).toEqual([])
  })

  it('keeps one entry when the same write is rejected again', () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejection('g1'))
    outbox.recordRejection(rejection('g1'))

    expect(outbox.getRejections()).toHaveLength(1)
  })

  it('reports a refused new row once, not again for its later changes', () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection(rejection('g1'))
    outbox.recordRejection({ ...rejection('g1'), op: 'update' })
    outbox.recordRejection({ ...rejection('g1'), op: 'delete' })
    outbox.recordRejection({ ...rejection('g2'), op: 'update' })

    expect(outbox.getRejections().map(r => [r.id, r.op])).toEqual([
      ['g1', 'insert'],
      ['g2', 'update']
    ])
  })

  it('keeps the latest 50 entries', () => {
    const outbox = createSyncOutbox()
    for (let i = 0; i < 60; i++) outbox.recordRejection(rejection(`g${i}`))

    expect(outbox.getRejections()).toHaveLength(50)
    expect(outbox.getRejections()[49].id).toBe('g59')
  })

  it('starts empty when the stored entries have another shape', () => {
    storage.set('sync-rejections', JSON.stringify([{ id: 'g1' }]))
    expect(createSyncOutbox().getRejections()).toEqual([])
  })

  it('restores the times of a refused run after a restart', () => {
    const run = {
      ...rejection('s1'),
      table: 'generator_sessions',
      occurredAt: 10,
      endedAt: 20
    }
    createSyncOutbox({ now: () => 30 }).recordRejection(run)

    expect(createSyncOutbox().getRejections()).toEqual([
      { ...run, timestamp: 30 }
    ])
  })

  it('keeps a refused edit and a refused delete of the same row apart', () => {
    const outbox = createSyncOutbox()
    outbox.recordRejection({ ...rejection('g1'), op: 'update' })
    outbox.recordRejection({ ...rejection('g1'), op: 'delete' })

    expect(outbox.getRejections().map(r => r.op)).toEqual(['update', 'delete'])
  })
})
