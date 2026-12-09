import { beforeEach, describe, expect, it, vi } from 'vitest'

const queryRaw = vi.fn()

vi.mock('@/lib/db', () => ({ prisma: { $queryRaw: queryRaw } }))

const { getFunnel, getSourceStats } = await import('./analytics')

beforeEach(() => {
  queryRaw.mockReset()
})

describe('getFunnel', () => {
  it('turns "reached" counts into step-by-step conversion', async () => {
    queryRaw.mockResolvedValue([
      { stage: 'applied', reached: BigInt(40) },
      { stage: 'screening', reached: BigInt(10) },
      { stage: 'technical', reached: BigInt(5) },
      { stage: 'final', reached: BigInt(2) },
      { stage: 'offer', reached: BigInt(1) },
      { stage: 'rejected', reached: BigInt(20) }, // not a funnel step
    ])

    const funnel = await getFunnel('u1')

    expect(funnel.map((step) => step.stage)).toEqual([
      'applied',
      'screening',
      'technical',
      'final',
      'offer',
    ])
    expect(funnel[0]).toEqual({ stage: 'applied', reached: 40, conversion: null })
    expect(funnel[1].conversion).toBe(0.25)
    expect(funnel[2].conversion).toBe(0.5)
    expect(funnel[4].conversion).toBe(0.5)
  })

  it('reports 0, not NaN, when the previous step was never reached', async () => {
    queryRaw.mockResolvedValue([{ stage: 'applied', reached: BigInt(3) }])

    const funnel = await getFunnel('u1')

    expect(funnel[1]).toEqual({ stage: 'screening', reached: 0, conversion: 0 })
    expect(funnel[2]).toEqual({ stage: 'technical', reached: 0, conversion: 0 })
  })
})

describe('getSourceStats', () => {
  it('computes reply rate per source from bigint SQL counts', async () => {
    queryRaw.mockResolvedValue([
      { source: 'referral', applied: BigInt(4), replied: BigInt(3), interviewed: BigInt(2), offers: BigInt(1) },
      { source: 'linkedin', applied: BigInt(20), replied: BigInt(2), interviewed: BigInt(1), offers: BigInt(0) },
    ])

    const stats = await getSourceStats('u1')

    expect(stats[0]).toEqual({
      source: 'referral',
      applied: 4,
      replied: 3,
      interviewed: 2,
      offers: 1,
      replyRate: 0.75,
    })
    expect(stats[1].replyRate).toBe(0.1)
  })
})
