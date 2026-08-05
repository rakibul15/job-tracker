import Link from 'next/link'
import { notFound } from 'next/navigation'
import { format, formatDistanceToNow } from 'date-fns'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { STAGE_LABELS, type Stage } from '@/lib/stages'
import { Card, EmptyState, StageBadge } from '@/components/ui'

export default async function AdminUserDetailPage(props: {
  params: Promise<{ id: string }>
}) {
  await requireAdmin()
  const { id } = await props.params

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      isBlocked: true,
      createdAt: true,
      applications: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          company: true,
          role: true,
          stage: true,
          source: true,
          archived: true,
          createdAt: true,
        },
      },
    },
  })
  if (!user) notFound()

  const stageCounts = user.applications.reduce<Record<string, number>>((counts, app) => {
    counts[app.stage] = (counts[app.stage] ?? 0) + 1
    return counts
  }, {})

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin" className="text-sm text-muted hover:text-foreground">
          ← Admin
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">{user.name}</h1>
        <p className="mt-1 text-sm text-muted">
          {user.email} · joined {format(user.createdAt, 'd MMM yyyy')} (
          {formatDistanceToNow(user.createdAt)} ago)
          {user.isBlocked && (
            <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-300">
              Blocked
            </span>
          )}
        </p>
      </div>

      <Card title={`Applications (${user.applications.length})`} className="!p-0">
        {user.applications.length === 0 ? (
          <EmptyState>Hasn&apos;t added any applications yet.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-sm">
              <thead>
                <tr className="border-b border-subtle text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 text-right font-medium">Added</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--border-subtle)]">
                {user.applications.map((application) => (
                  <tr key={application.id}>
                    <td className="px-4 py-3 font-medium">
                      {application.company}
                      {application.archived && (
                        <span className="ml-2 text-xs text-muted">(archived)</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{application.role}</td>
                    <td className="px-4 py-3">
                      <StageBadge stage={application.stage as Stage} />
                    </td>
                    <td className="px-4 py-3 capitalize text-muted">{application.source}</td>
                    <td className="px-4 py-3 text-right text-xs text-muted">
                      {format(application.createdAt, 'd MMM yyyy')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {Object.keys(stageCounts).length > 0 && (
        <Card title="By stage">
          <ul className="flex flex-wrap gap-2">
            {Object.entries(stageCounts).map(([stage, count]) => (
              <li
                key={stage}
                className="rounded-full border border-subtle px-3 py-1 text-xs"
              >
                {STAGE_LABELS[stage as Stage] ?? stage}: {count}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
