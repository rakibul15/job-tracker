'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { register, type AuthState } from '../actions'
import { AuthCard, Field, SubmitButton } from '../ui'

export default function RegisterPage() {
  const [state, formAction] = useActionState<AuthState, FormData>(
    register,
    undefined,
  )

  return (
    <AuthCard>
      <form action={formAction} className="space-y-4">
        <Field label="Name" name="name" autoComplete="name" required />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
        />

        {state?.error && (
          <p className="text-sm text-rose-600 dark:text-rose-400">{state.error}</p>
        )}

        <SubmitButton>Create account</SubmitButton>
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link href="/login" className="font-medium underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthCard>
  )
}
