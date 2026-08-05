import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { logout } from '../(auth)/actions'
import { NavLink } from '@/components/nav-link'
import { ThemeToggle } from '@/components/theme-toggle'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await requireUser()

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-subtle bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
          <Link href="/" className="font-semibold tracking-tight">
            Job Tracker
          </Link>

          <nav className="flex items-center gap-1">
            <NavLink href="/">Dashboard</NavLink>
            <NavLink href="/applications">Applications</NavLink>
            <NavLink href="/analytics">Analytics</NavLink>
            {user.role === 'admin' && <NavLink href="/admin">Admin</NavLink>}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <ThemeToggle />
            <span className="hidden text-sm text-muted sm:inline">{user.name}</span>
            <form action={logout}>
              <button
                type="submit"
                className="rounded-md border border-subtle px-2.5 py-1.5 text-sm transition hover:bg-background"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
    </div>
  )
}
