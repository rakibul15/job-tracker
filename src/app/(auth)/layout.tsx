import { ThemeToggle } from '@/components/theme-toggle'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-4 flex justify-center">
          <ThemeToggle />
        </div>
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">Job Tracker</h1>
          <p className="mt-1 text-sm text-muted">
            Every application, every stage, and what actually works.
          </p>
        </div>
        {children}
      </div>
    </div>
  )
}
