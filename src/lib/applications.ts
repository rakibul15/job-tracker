import { prisma } from '@/lib/db'
import { canTransition, isStage, type Stage } from '@/lib/stages'

export class StageTransitionError extends Error {}

type CreateInput = {
  userId: string
  company: string
  role: string
  jobUrl?: string | null
  source?: string
  location?: string | null
  isRemote?: boolean
  salaryMin?: number | null
  salaryMax?: number | null
  currency?: string
  stage?: Stage
  appliedAt?: Date | null
  notes?: string | null
}

/**
 * Creates an application together with the StageEvent that opens its history.
 * Every application has at least one event, so analytics never has to special-
 * case "was created directly in stage X".
 */
export async function createApplication(input: CreateInput) {
  const stage: Stage = input.stage ?? 'saved'
  const now = new Date()
  const appliedAt =
    input.appliedAt ?? (stage !== 'saved' ? now : null)

  return prisma.application.create({
    data: {
      userId: input.userId,
      company: input.company,
      role: input.role,
      jobUrl: input.jobUrl ?? null,
      source: input.source ?? 'direct',
      location: input.location ?? null,
      isRemote: input.isRemote ?? false,
      salaryMin: input.salaryMin ?? null,
      salaryMax: input.salaryMax ?? null,
      currency: input.currency ?? 'USD',
      stage,
      appliedAt,
      notes: input.notes ?? null,
      lastActivityAt: now,
      stageEvents: {
        create: { fromStage: null, toStage: stage, occurredAt: now },
      },
    },
  })
}

/**
 * The only supported way to change an application's stage.
 *
 * Writes the transition to StageEvent (the source of truth) and refreshes the
 * cached `stage` on Application in the same transaction, so the two can never
 * drift apart.
 */
export async function moveStage(opts: {
  userId: string
  applicationId: string
  toStage: string
  note?: string | null
  occurredAt?: Date
}) {
  const { userId, applicationId, note } = opts
  const occurredAt = opts.occurredAt ?? new Date()

  if (!isStage(opts.toStage)) {
    throw new StageTransitionError(`Unknown stage: ${opts.toStage}`)
  }
  const toStage: Stage = opts.toStage

  return prisma.$transaction(async (tx) => {
    const application = await tx.application.findFirst({
      where: { id: applicationId, userId },
      select: { id: true, stage: true, appliedAt: true },
    })

    if (!application) {
      throw new StageTransitionError('Application not found')
    }

    const fromStage = application.stage as Stage
    if (!canTransition(fromStage, toStage)) {
      throw new StageTransitionError(
        `Cannot move from ${fromStage} to ${toStage}`,
      )
    }

    await tx.stageEvent.create({
      data: { applicationId, fromStage, toStage, occurredAt, note: note ?? null },
    })

    return tx.application.update({
      where: { id: applicationId },
      data: {
        stage: toStage,
        lastActivityAt: occurredAt,
        // First time it actually goes out the door.
        appliedAt:
          application.appliedAt ?? (toStage !== 'saved' ? occurredAt : null),
      },
    })
  })
}

/**
 * Applications sitting untouched in a live stage — the follow-up list.
 *
 * The window has an upper bound on purpose. Something silent for six months
 * isn't waiting on a nudge, it's dead, and letting it sit at the top of the
 * list buries the ones a follow-up could still rescue. Results come back
 * most-recently-quiet first for the same reason.
 */
export async function findStaleApplications(
  userId: string,
  { minDays, maxDays = 90 }: { minDays: number; maxDays?: number },
) {
  const day = 24 * 60 * 60 * 1000
  const now = Date.now()

  return prisma.application.findMany({
    where: {
      userId,
      archived: false,
      lastActivityAt: {
        lt: new Date(now - minDays * day),
        gt: new Date(now - maxDays * day),
      },
      stage: { in: ['applied', 'screening', 'technical', 'final'] },
    },
    orderBy: { lastActivityAt: 'desc' },
  })
}
