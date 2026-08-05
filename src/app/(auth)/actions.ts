'use server'

import { redirect } from 'next/navigation'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import {
  createSession,
  destroySession,
  hashPassword,
  verifyPassword,
} from '@/lib/auth'

export type AuthState = { error?: string } | undefined

const credentials = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
})

const registration = credentials.extend({
  name: z.string().trim().min(1, 'Name is required').max(80),
})

export async function login(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = credentials.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  })

  // Same message either way — don't leak which emails have accounts.
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return { error: 'Email or password is incorrect' }
  }

  // Only reveal block status after the password already checked out — this
  // doesn't leak anything an attacker didn't already confirm.
  if (user.isBlocked) {
    return { error: 'This account has been blocked. Contact support if that seems wrong.' }
  }

  await createSession(user.id)
  redirect('/')
}

export async function register(
  _prev: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = registration.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  })
  if (existing) {
    return { error: 'An account with that email already exists' }
  }

  const user = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
    },
  })

  await createSession(user.id)
  redirect('/')
}

export async function logout() {
  await destroySession()
  redirect('/login')
}
