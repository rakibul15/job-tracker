import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { STAGES, isStage, type Stage } from '@/lib/stages'
import { Card, EmptyState, StageBadge } from '@/components/ui'
import { FilterBar } from './filter-bar'
import { ViewToggle } from './view-toggle'
import { Board, type BoardApplication } from './board'

const SOURCES = ['linkedin', 'upwork', 'referral', 'direct', 'toptal', 'other']

export default async function ApplicationsPage(
  props: PageProps<'/applications'>,
) {
  const user = await requireUser()
  const params = await props.searchParams

  const first = (value: string | string[] | undefined) =>
    Array.isArray(value) ? value[0] : value

  const stage = first(params.stage)
  const source = first(params.source)
  const query = first(params.q)?.trim()

  const applications = await prisma.application.findMany({
    where: {
      userId: user.id,
      archived: false,
      ...(stage && isStage(stage) ? { stage } : {}),
      ...(source ? { source } : {}),
      ...(query
        ? {
            OR: [
              { company: { contains: query } },
              { role: { contains: query } },
              { notes: { contains: query } },
            ],
          }
        : {}),
    },
    orderBy: { lastActivityAt: 'desc' },
    include: { _count: { select: { interviews: true } } },
  })

  const boardApplications: BoardApplication[] = applications.map((application) => ({
    id: application.id,
    company: application.company,
    role: application.role,
    location: application.location,
    source: application.source,
    stage: application.stage,
    salaryMin: application.salaryMin,
    salaryMax: application.salaryMax,
    // Dates cross the server/client boundary as ISO strings — Board turns
    // this back into a Date only where it needs to format one.
    lastActivityAt: application.lastActivityAt.toISOString(),
    interviewCount: application._count.interviews,
  }))

  const tableView = (
    <Card className="!p-0">
      {applications.length === 0 ? (
        <EmptyState>No applications match these filters.</EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-sm">
            <thead>
              <tr className="border-b border-subtle text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">Salary</th>
                <th className="px-4 py-3 text-right font-medium">Last activity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border-subtle)]">
              {applications.map((application) => (
                <tr key={application.id} className="transition hover:bg-background">
                  <td className="px-4 py-3 font-medium">
                    <Link
                      href={`/applications/${application.id}`}
                      className="hover:underline"
                    >
                      {application.company}
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <span className="block">{application.role}</span>
                    <span className="block text-xs text-muted">
                      {application.location}
                      {application._count.interviews > 0 &&
                        ` · ${application._count.interviews} interview${
                          application._count.interviews > 1 ? 's' : ''
                        }`}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <StageBadge stage={application.stage as Stage} />
                  </td>
                  <td className="px-4 py-3 capitalize text-muted">
                    {application.source}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-muted">
                    {application.salaryMin && application.salaryMax
                      ? `${(application.salaryMin / 1000).toFixed(0)}–${(
                          application.salaryMax / 1000
                        ).toFixed(0)}k`
                      : '—'}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-muted">
                    {formatDistanceToNow(application.lastActivityAt)} ago
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )

  const boardView =
    applications.length === 0 ? (
      <Card>
        <EmptyState>No applications match these filters.</EmptyState>
      </Card>
    ) : (
      <Board applications={boardApplications} />
    )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Applications</h1>
          <p className="mt-1 text-sm text-muted">
            {applications.length} shown
            {stage || source || query ? ' (filtered)' : ''}
          </p>
        </div>

        <Link
          href="/applications/new"
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          Add application
        </Link>
      </div>

      <FilterBar stages={[...STAGES]} sources={SOURCES} />

      <ViewToggle table={tableView} board={boardView} />
    </div>
  )
}
