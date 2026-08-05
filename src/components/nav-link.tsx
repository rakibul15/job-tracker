'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export function NavLink({
  href,
  children,
}: {
  href: string
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const active = href === '/' ? pathname === '/' : pathname.startsWith(href)

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'rounded-md bg-background px-3 py-1.5 text-sm font-medium'
          : 'rounded-md px-3 py-1.5 text-sm text-muted transition hover:text-foreground'
      }
    >
      {children}
    </Link>
  )
}
