import { cache } from 'react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { SignJWT, jwtVerify } from 'jose'
import { compare, hash } from 'bcryptjs'
import { prisma } from '@/lib/db'

const COOKIE_NAME = 'jt_session'
const SESSION_DAYS = 30

function secret() {
  const value = process.env.AUTH_SECRET
  if (!value || value.length < 32) {
    throw new Error('AUTH_SECRET must be set to a random string of 32+ characters')
  }
  return new TextEncoder().encode(value)
}

export function hashPassword(password: string) {
  return hash(password, 12)
}

export function verifyPassword(password: string, passwordHash: string) {
  return compare(password, passwordHash)
}

/** Issues a signed session token and writes it as an httpOnly cookie. */
export async function createSession(userId: string) {
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000)

  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(secret())

  const store = await cookies()
  store.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  })
}

export async function destroySession() {
  const store = await cookies()
  store.delete(COOKIE_NAME)
}

async function readSessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_NAME)?.value
  if (!token) return null

  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] })
    return typeof payload.sub === 'string' ? payload.sub : null
  } catch {
    // Expired or tampered with — treat as signed out.
    return null
  }
}

/**
 * Deduped per request, so a page and its children can each ask for the user
 * without re-running the token verify and the user lookup.
 */
export const getCurrentUser = cache(async () => {
  const userId = await readSessionUserId()
  if (!userId) return null

  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, isBlocked: true },
  })
})

/**
 * The check every page and every mutation should actually use. A blocked
 * account can still hold a valid, unexpired session cookie — blocking only
 * has teeth if every read and every write re-checks `isBlocked` here, not
 * just the login form.
 */
export async function getActiveUser() {
  const user = await getCurrentUser()
  if (!user || user.isBlocked) return null
  return user
}

export async function requireUser() {
  const user = await getActiveUser()
  if (!user) redirect('/login')
  return user
}

/** Gate for /admin. Redirects non-admins to the dashboard, not a 404 —
 * nothing here is sensitive enough to need hiding the route's existence. */
export async function requireAdmin() {
  const user = await requireUser()
  if (user.role !== 'admin') redirect('/')
  return user
}
