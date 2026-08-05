import Link from 'next/link'
import { format, formatDistanceToNow } from 'date-fns'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { Card, StatTile } from '@/components/ui'
import { ConfirmSubmitButton } from '@/components/confirm-submit-button'
import { toggleUserBlockedAction, deleteUserAction } from './actions'

export default async function AdminPage() {
  const admin = await requireAdmin()

  const [totalUsers, totalApplications, blockedCount, users] = await Promise.all([
    prisma.user.count(),
    prisma.application.count(),
    prisma.user.count({ where: { isBlocked: true } }),
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isBlocked: true,
        createdAt: true,
        _count: { select: { applications: true } },
      },
    }),
  ])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
        <p className="mt-1 text-sm text-muted">
          Who&apos;s using the tool and how much — no one else&apos;s application
          notes, contacts, or interview feedback are shown here.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile label="Users" value={String(totalUsers)} />
        <StatTile label="Applications tracked" value={String(totalApplications)} />
        <StatTile label="Blocked" value={String(blockedCount)} />
      </div>

      <Card title="Users" className="!p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead>
              <tr className="border-b border-subtle text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 text-right font-medium">Applications</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[color:var(--border-subtle)]">
              {users.map((user) => {
                const isSelf = user.id === admin.id
                return (
                  <tr key={user.id} className="transition hover:bg-background">
                    <td className="px-4 py-3 font-medium">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="hover:underline"
                      >
                        {user.name}
                      </Link>
                      {user.role === 'admin' && (
                        <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-medium text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                          admin
                        </span>
                      )}
                      {isSelf && <span className="ml-2 text-xs text-muted">(you)</span>}
                    </td>
                    <td className="px-4 py-3 text-muted">{user.email}</td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {format(user.createdAt, 'd MMM yyyy')} ·{' '}
                      {formatDistanceToNow(user.createdAt)} ago
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {user._count.applications}
                    </td>
                    <td className="px-4 py-3">
                      {user.isBlocked ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          Blocked
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isSelf ? (
                        <span className="block text-right text-xs text-muted">—</span>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <form
                            action={toggleUserBlockedAction.bind(
                              null,
                              user.id,
                              !user.isBlocked,
                            )}
                          >
                            <button
                              type="submit"
                              className="rounded-md border border-subtle px-2 py-1 text-xs transition hover:bg-background"
                            >
                              {user.isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          </form>
                          <form action={deleteUserAction.bind(null, user.id)}>
                            <ConfirmSubmitButton
                              confirmMessage={`Delete ${user.name}? This permanently deletes their account and every application, contact, and interview they've recorded. This can't be undone.`}
                              className="rounded-md border border-rose-300 px-2 py-1 text-xs text-rose-600 transition hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40"
                            >
                              Delete
                            </ConfirmSubmitButton>
                          </form>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
