'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { login, type AuthState } from '../actions'
import { AuthCard, Field, SubmitButton } from '../ui'

export default function LoginPage() {
  const [state, formAction] = useActionState<AuthState, FormData>(login, undefined)

  return (
    <AuthCard>
      <form action={formAction} className="space-y-4">
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          defaultValue="demo@jobtracker.dev"
          required
        />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          defaultValue="demo1234"
          required
        />

        {state?.error && (
          <p className="text-sm text-rose-600 dark:text-rose-400">{state.error}</p>
        )}

        <SubmitButton>Sign in</SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        No account?{' '}
        <Link href="/register" className="font-medium underline underline-offset-4">
          Create one
        </Link>
      </p>

      <p className="mt-4 rounded-md bg-slate-100 px-3 py-2 text-center text-xs text-muted dark:bg-slate-800/60">
        Demo account is pre-filled — just hit sign in.
      </p>
    </AuthCard>
  )
}
