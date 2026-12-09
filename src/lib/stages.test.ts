import { describe, expect, it } from 'vitest'
import {
  CLOSED_STAGES,
  FUNNEL_STAGES,
  STAGES,
  TERMINAL_STAGES,
  canTransition,
  isStage,
  pipelineIndex,
} from './stages'

describe('isStage', () => {
  it('accepts every known stage', () => {
    for (const stage of STAGES) expect(isStage(stage)).toBe(true)
  })

  it('rejects anything else, including near-misses', () => {
    expect(isStage('interview')).toBe(false)
    expect(isStage('Applied')).toBe(false)
    expect(isStage('')).toBe(false)
  })
})

describe('canTransition', () => {
  it('allows skipping steps, because real job hunts do', () => {
    expect(canTransition('applied', 'final')).toBe(true)
    expect(canTransition('saved', 'offer')).toBe(true)
  })

  it('allows moving backwards out of a live stage', () => {
    expect(canTransition('technical', 'screening')).toBe(true)
  })

  it('treats a move to the same stage as a no-op, not a transition', () => {
    expect(canTransition('applied', 'applied')).toBe(false)
  })

  it('never leaves a terminal stage', () => {
    for (const from of TERMINAL_STAGES) {
      for (const to of STAGES) expect(canTransition(from, to)).toBe(false)
    }
  })

  it('lets a ghosted application come back to life', () => {
    expect(canTransition('ghosted', 'screening')).toBe(true)
  })
})

describe('stage groups', () => {
  it('keeps `saved` out of the funnel so applied-stage conversion stays meaningful', () => {
    expect(FUNNEL_STAGES).not.toContain('saved')
    expect(FUNNEL_STAGES[0]).toBe('applied')
  })

  it('counts ghosted as closed but not terminal', () => {
    expect(CLOSED_STAGES).toContain('ghosted')
    expect(TERMINAL_STAGES).not.toContain('ghosted')
  })

  it('puts closed stages off the board', () => {
    expect(pipelineIndex('rejected')).toBe(-1)
    expect(pipelineIndex('applied')).toBeLessThan(pipelineIndex('offer'))
  })
})
