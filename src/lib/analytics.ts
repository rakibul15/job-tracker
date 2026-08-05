import { prisma } from '@/lib/db'
import { FUNNEL_STAGES, type Stage } from '@/lib/stages'

/**
 * All of these read from StageEvent rather than Application.stage. "How many
 * reached the technical round" is a question about history — an application
 * that was rejected after a technical still counts, even though its current
 * stage is `rejected`.
 *
 * The aggregation runs in SQL. Pulling every row into JS and reducing would
 * work at demo scale and fall over at real scale.
 */

const num = (value: unknown) => Number(value ?? 0)

export type FunnelStep = {
  stage: Stage
  reached: number
  /** Share of the previous step that made it here. */
  conversion: number | null
}

export async function getFunnel(userId: string): Promise<FunnelStep[]> {
  const rows = await prisma.$queryRaw<{ stage: string; reached: bigint }[]>`
    SELECT se."toStage" AS stage, COUNT(DISTINCT se."applicationId") AS reached
    FROM "StageEvent" se
    JOIN "Application" a ON a."id" = se."applicationId"
    WHERE a."userId" = ${userId} AND a."archived" = false
    GROUP BY se."toStage"
  `

  const counts = new Map(rows.map((row) => [row.stage, num(row.reached)]))

  return FUNNEL_STAGES.map((stage, index) => {
    const reached = counts.get(stage) ?? 0
    const previous = index === 0 ? null : counts.get(FUNNEL_STAGES[index - 1]) ?? 0

    return {
      stage,
      reached,
      conversion: previous === null ? null : previous > 0 ? reached / previous : 0,
    }
  })
}

export type SourceStat = {
  source: string
  applied: number
  replied: number
  interviewed: number
  offers: number
  replyRate: number
}

/**
 * "Replied" means the application ever reached screening — the first point at
 * which a human on the other side actually engaged.
 */
export async function getSourceStats(userId: string): Promise<SourceStat[]> {
  const rows = await prisma.$queryRaw<
    {
      source: string
      applied: bigint
      replied: bigint
      interviewed: bigint
      offers: bigint
    }[]
  >`
    SELECT
      a."source" AS source,
      COUNT(*) AS applied,
      SUM(CASE WHEN reached."screening" IS NOT NULL THEN 1 ELSE 0 END) AS replied,
      SUM(CASE WHEN reached."technical" IS NOT NULL THEN 1 ELSE 0 END) AS interviewed,
      SUM(CASE WHEN reached."offer"     IS NOT NULL THEN 1 ELSE 0 END) AS offers
    FROM "Application" a
    LEFT JOIN (
      SELECT
        "applicationId",
        MAX(CASE WHEN "toStage" = 'screening' THEN 1 END) AS "screening",
        MAX(CASE WHEN "toStage" = 'technical' THEN 1 END) AS "technical",
        MAX(CASE WHEN "toStage" = 'offer'     THEN 1 END) AS "offer"
      FROM "StageEvent"
      GROUP BY "applicationId"
    ) reached ON reached."applicationId" = a."id"
    WHERE a."userId" = ${userId}
      AND a."archived" = false
      AND a."appliedAt" IS NOT NULL
    GROUP BY a."source"
    ORDER BY applied DESC
  `

  return rows.map((row) => {
    const applied = num(row.applied)
    const replied = num(row.replied)
    return {
      source: row.source,
      applied,
      replied,
      interviewed: num(row.interviewed),
      offers: num(row.offers),
      replyRate: applied > 0 ? replied / applied : 0,
    }
  })
}

export type TimeMetrics = {
  /** Days from applying to the first sign of life, averaged. */
  avgDaysToFirstResponse: number | null
  /** How long applications sit in each stage before moving on. */
  avgDaysInStage: { stage: string; days: number; samples: number }[]
}

export async function getTimeMetrics(userId: string): Promise<TimeMetrics> {
  const [firstResponse] = await prisma.$queryRaw<{ avg_days: number | null }[]>`
    SELECT AVG(EXTRACT(EPOCH FROM (first_reply."at" - a."appliedAt")) / 86400.0) AS avg_days
    FROM "Application" a
    JOIN (
      SELECT "applicationId", MIN("occurredAt") AS "at"
      FROM "StageEvent"
      WHERE "toStage" NOT IN ('saved', 'applied')
      GROUP BY "applicationId"
    ) first_reply ON first_reply."applicationId" = a."id"
    WHERE a."userId" = ${userId}
      AND a."archived" = false
      AND a."appliedAt" IS NOT NULL
      AND first_reply."at" >= a."appliedAt"
  `

  // Pair each event with the one after it; the gap is time spent in the
  // earlier stage. Applications still sitting in a stage have no next event
  // and are excluded — this measures completed stays only.
  const inStage = await prisma.$queryRaw<
    { stage: string; days: number; samples: bigint }[]
  >`
    SELECT
      se."toStage" AS stage,
      AVG(EXTRACT(EPOCH FROM (next."occurredAt" - se."occurredAt")) / 86400.0) AS days,
      COUNT(*) AS samples
    FROM "StageEvent" se
    JOIN "Application" a ON a."id" = se."applicationId"
    JOIN "StageEvent" next
      ON next."applicationId" = se."applicationId"
     AND next."occurredAt" = (
       SELECT MIN(inner_event."occurredAt")
       FROM "StageEvent" inner_event
       WHERE inner_event."applicationId" = se."applicationId"
         AND inner_event."occurredAt" > se."occurredAt"
     )
    WHERE a."userId" = ${userId}
      AND a."archived" = false
      AND se."toStage" IN ('applied', 'screening', 'technical', 'final')
    GROUP BY se."toStage"
  `

  const order = ['applied', 'screening', 'technical', 'final']

  return {
    avgDaysToFirstResponse: firstResponse?.avg_days ?? null,
    avgDaysInStage: inStage
      .map((row) => ({
        stage: row.stage,
        days: num(row.days),
        samples: num(row.samples),
      }))
      .sort((a, b) => order.indexOf(a.stage) - order.indexOf(b.stage)),
  }
}

export type MonthlyPoint = {
  month: string
  applied: number
  replied: number
  offers: number
}

export async function getMonthlyTrend(userId: string): Promise<MonthlyPoint[]> {
  const rows = await prisma.$queryRaw<
    { month: string; applied: bigint; replied: bigint; offers: bigint }[]
  >`
    SELECT
      to_char(a."appliedAt", 'YYYY-MM') AS month,
      COUNT(*) AS applied,
      SUM(CASE WHEN reached."screening" IS NOT NULL THEN 1 ELSE 0 END) AS replied,
      SUM(CASE WHEN reached."offer"     IS NOT NULL THEN 1 ELSE 0 END) AS offers
    FROM "Application" a
    LEFT JOIN (
      SELECT
        "applicationId",
        MAX(CASE WHEN "toStage" = 'screening' THEN 1 END) AS "screening",
        MAX(CASE WHEN "toStage" = 'offer'     THEN 1 END) AS "offer"
      FROM "StageEvent"
      GROUP BY "applicationId"
    ) reached ON reached."applicationId" = a."id"
    WHERE a."userId" = ${userId}
      AND a."archived" = false
      AND a."appliedAt" IS NOT NULL
    GROUP BY month
    ORDER BY month ASC
  `

  return rows.map((row) => ({
    month: row.month,
    applied: num(row.applied),
    replied: num(row.replied),
    offers: num(row.offers),
  }))
}

/** Headline numbers for the dashboard tiles. */
export async function getOverview(userId: string) {
  const [total, live, offers, funnel] = await Promise.all([
    prisma.application.count({ where: { userId, archived: false } }),
    prisma.application.count({
      where: {
        userId,
        archived: false,
        stage: { in: ['applied', 'screening', 'technical', 'final'] },
      },
    }),
    prisma.application.count({ where: { userId, archived: false, stage: 'offer' } }),
    getFunnel(userId),
  ])

  const applied = funnel.find((step) => step.stage === 'applied')?.reached ?? 0
  const replied = funnel.find((step) => step.stage === 'screening')?.reached ?? 0

  return {
    total,
    live,
    offers,
    applied,
    replyRate: applied > 0 ? replied / applied : 0,
  }
}
