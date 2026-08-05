import Link from 'next/link'
import { formatDistanceToNow, format } from 'date-fns'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { getOverview } from '@/lib/analytics'
import { findStaleApplications } from '@/lib/applications'
import { STAGE_LABELS, type Stage } from '@/lib/stages'
import { Card, EmptyState, StageBadge, StatTile } from '@/components/ui'

const STALE_AFTER_DAYS = 10
// Past this, a follow-up isn't the right move any more — those want archiving.
const STALE_WINDOW_DAYS = 60

export default async function DashboardPage() {
  const user = await requireUser()

  const [overview, stale, upcoming, recent] = await Promise.all([
    getOverview(user.id),
    findStaleApplications(user.id, {
      minDays: STALE_AFTER_DAYS,
      maxDays: STALE_WINDOW_DAYS,
    }),
    prisma.interview.findMany({
      where: {
        scheduledAt: { gte: new Date() },
        application: { userId: user.id, archived: false },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 5,
      include: { application: { select: { company: true, role: true } } },
    }),
    prisma.stageEvent.findMany({
      where: { application: { userId: user.id, archived: false } },
      orderBy: { occurredAt: 'desc' },
      take: 8,
      include: { application: { select: { id: true, company: true, role: true } } },
    }),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Welcome back, {user.name.split(' ')[0]}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {overview.live} applications still in play.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          label="Total"
          value={String(overview.total)}
          hint="applications tracked"
        />
        <StatTile label="In play" value={String(overview.live)} hint="not yet closed" />
        <StatTile
          label="Reply rate"
          value={`${Math.round(overview.replyRate * 100)}%`}
          hint={`${overview.applied} applied`}
        />
        <StatTile label="Offers" value={String(overview.offers)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title={`Needs a follow-up (${stale.length})`}
          action={
            <span className="text-xs text-muted">
              quiet for {STALE_AFTER_DAYS}–{STALE_WINDOW_DAYS} days
            </span>
          }
        >
          {stale.length === 0 ? (
            <EmptyState>Nothing is going stale. Good.</EmptyState>
          ) : (
            <ul className="divide-y divide-[color:var(--border-subtle)]">
              {stale.slice(0, 6).map((application) => (
                <li key={application.id}>
                  <Link
                    href={`/applications/${application.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 transition hover:opacity-70"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {application.company}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {application.role}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <StageBadge stage={application.stage as Stage} />
                      <span className="w-20 text-right text-xs text-muted">
                        {formatDistanceToNow(application.lastActivityAt)} ago
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Upcoming interviews">
          {upcoming.length === 0 ? (
            <EmptyState>No interviews scheduled.</EmptyState>
          ) : (
            <ul className="divide-y divide-[color:var(--border-subtle)]">
              {upcoming.map((interview) => (
                <li
                  key={interview.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">
                      {interview.application.company}
                    </span>
                    <span className="block truncate text-xs capitalize text-muted">
                      {interview.type.replace('_', ' ')} ·{' '}
                      {interview.durationMin ?? 60} min
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted">
                    <span className="block">
                      {format(interview.scheduledAt, 'EEE d MMM')}
                    </span>
                    <span className="block">
                      in {formatDistanceToNow(interview.scheduledAt)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Recent activity">
        <ol className="divide-y divide-[color:var(--border-subtle)]">
          {recent.map((event) => (
            <li
              key={event.id}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <span className="min-w-0 truncate">
                <Link
                  href={`/applications/${event.application.id}`}
                  className="font-medium hover:underline"
                >
                  {event.application.company}
                </Link>{' '}
                <span className="text-muted">
                  {event.fromStage
                    ? `moved ${STAGE_LABELS[event.fromStage as Stage]} → ${
                        STAGE_LABELS[event.toStage as Stage]
                      }`
                    : `added as ${STAGE_LABELS[event.toStage as Stage]}`}
                </span>
              </span>
              <span className="shrink-0 text-xs text-muted">
                {formatDistanceToNow(event.occurredAt)} ago
              </span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  )
}
