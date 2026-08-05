export const STAGES = [
  'saved',
  'applied',
  'screening',
  'technical',
  'final',
  'offer',
  'rejected',
  'ghosted',
  'withdrawn',
] as const

export type Stage = (typeof STAGES)[number]

/** The columns that make up the board, in order. */
export const PIPELINE_STAGES: Stage[] = [
  'saved',
  'applied',
  'screening',
  'technical',
  'final',
  'offer',
]

/**
 * The conversion funnel. `saved` is deliberately excluded: it's a bookmark,
 * not a step every application passes through, so counting it as the first
 * rung makes the applied-stage conversion meaningless.
 */
export const FUNNEL_STAGES: Stage[] = [
  'applied',
  'screening',
  'technical',
  'final',
  'offer',
]

/** Stages an application can't move out of. */
export const TERMINAL_STAGES: Stage[] = ['offer', 'rejected', 'withdrawn']

/** Everything that isn't still in play. */
export const CLOSED_STAGES: Stage[] = [...TERMINAL_STAGES, 'ghosted']

export const STAGE_LABELS: Record<Stage, string> = {
  saved: 'Saved',
  applied: 'Applied',
  screening: 'Screening',
  technical: 'Technical',
  final: 'Final',
  offer: 'Offer',
  rejected: 'Rejected',
  ghosted: 'Ghosted',
  withdrawn: 'Withdrawn',
}

export const STAGE_COLORS: Record<Stage, string> = {
  saved: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  applied: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  screening: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
  technical: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
  final: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
  offer: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  rejected: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  ghosted: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
  withdrawn: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
}

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value)
}

/**
 * A move is legal unless it starts from a terminal stage. Everything else is
 * allowed — real job hunts skip steps, and forcing a strict order would just
 * make people record the wrong thing.
 */
export function canTransition(from: Stage, to: Stage): boolean {
  if (from === to) return false
  return !TERMINAL_STAGES.includes(from)
}

/** How far along the funnel a stage sits. Closed stages are not on it. */
export function pipelineIndex(stage: Stage): number {
  return PIPELINE_STAGES.indexOf(stage)
}
