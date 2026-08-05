import Link from 'next/link'
import { NewApplicationForm } from './new-application-form'

export default function NewApplicationPage() {
  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/applications" className="text-sm text-muted hover:text-foreground">
          ← Applications
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">Add application</h1>
        <p className="mt-1 text-sm text-muted">
          Paste the job posting URL to pull in the details, or just fill the form in yourself.
        </p>
      </div>

      <NewApplicationForm />
    </div>
  )
}
