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
})
