import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * moveStage is the one place a stage changes, and it has to keep two things in
 * sync: the StageEvent history (source of truth) and the cached
 * Application.stage. These tests pin that contract down against a fake
 * transaction, so a refactor can't quietly write one without the other.
 */

const tx = {
  application: { findFirst: vi.fn(), update: vi.fn() },
  stageEvent: { create: vi.fn() },
}

vi.mock('@/lib/db', () => ({
  prisma: {
    $transaction: (fn: (client: typeof tx) => unknown) => fn(tx),
  },
}))

const { moveStage, StageTransitionError } = await import('./applications')

const when = new Date('2026-12-01T10:00:00Z')

beforeEach(() => {
  vi.clearAllMocks()
  tx.application.update.mockImplementation(({ data }) => Promise.resolve({ id: 'app-1', ...data }))
})

describe('moveStage', () => {
  it('writes the event and refreshes the cached stage together', async () => {
    tx.application.findFirst.mockResolvedValue({ id: 'app-1', stage: 'applied', appliedAt: when })

    const result = await moveStage({
      userId: 'u1',
      applicationId: 'app-1',
      toStage: 'screening',
      note: 'Recruiter replied',
      occurredAt: when,
    })

    expect(tx.stageEvent.create).toHaveBeenCalledWith({
      data: {
        applicationId: 'app-1',
        fromStage: 'applied',
        toStage: 'screening',
        occurredAt: when,
        note: 'Recruiter replied',
      },
    })
    expect(result.stage).toBe('screening')
    expect(result.lastActivityAt).toBe(when)
  })

  it('only looks up applications that belong to the caller', async () => {
    tx.application.findFirst.mockResolvedValue(null)

    await expect(
      moveStage({ userId: 'someone-else', applicationId: 'app-1', toStage: 'offer' }),
    ).rejects.toBeInstanceOf(StageTransitionError)

    expect(tx.application.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'app-1', userId: 'someone-else' } }),
    )
    expect(tx.stageEvent.create).not.toHaveBeenCalled()
  })

  it('rejects unknown stages before touching the database', async () => {
    await expect(
      moveStage({ userId: 'u1', applicationId: 'app-1', toStage: 'interview' }),
    ).rejects.toThrow('Unknown stage')
    expect(tx.application.findFirst).not.toHaveBeenCalled()
  })

  it('refuses to move out of a terminal stage and writes nothing', async () => {
    tx.application.findFirst.mockResolvedValue({ id: 'app-1', stage: 'rejected', appliedAt: when })

    await expect(
      moveStage({ userId: 'u1', applicationId: 'app-1', toStage: 'screening' }),
    ).rejects.toThrow('Cannot move from rejected to screening')
    expect(tx.stageEvent.create).not.toHaveBeenCalled()
    expect(tx.application.update).not.toHaveBeenCalled()
  })

  it('stamps appliedAt the first time an application leaves `saved`', async () => {
    tx.application.findFirst.mockResolvedValue({ id: 'app-1', stage: 'saved', appliedAt: null })

    const result = await moveStage({
      userId: 'u1',
      applicationId: 'app-1',
      toStage: 'applied',
      occurredAt: when,
    })

    expect(result.appliedAt).toBe(when)
  })

  it('keeps the original appliedAt on later moves', async () => {
    const firstApplied = new Date('2026-11-01T09:00:00Z')
    tx.application.findFirst.mockResolvedValue({
      id: 'app-1',
      stage: 'screening',
      appliedAt: firstApplied,
    })

    const result = await moveStage({
      userId: 'u1',
      applicationId: 'app-1',
      toStage: 'technical',
      occurredAt: when,
    })

    expect(result.appliedAt).toBe(firstApplied)
  })
})
