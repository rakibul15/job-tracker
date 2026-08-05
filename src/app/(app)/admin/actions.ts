'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/auth'
import { prisma } from '@/lib/db'

/**
 * Both actions refuse to target the calling admin's own account. Blocking
 * yourself locks you out immediately (isBlocked is checked on every request,
 * admin or not) with no second admin around to undo it — there's no
 * bootstrap-another-admin flow here, so it's a one-way trap, not a safety net.
 */
async function assertNotSelf(adminId: string, targetId: string) {
  if (adminId === targetId) {
    throw new Error("You can't do that to your own account.")
  }
}

export async function toggleUserBlockedAction(userId: string, blocked: boolean) {
  const admin = await requireAdmin()
  await assertNotSelf(admin.id, userId)

  await prisma.user.update({ where: { id: userId }, data: { isBlocked: blocked } })
  revalidatePath('/admin')
}

export async function deleteUserAction(userId: string) {
  const admin = await requireAdmin()
  await assertNotSelf(admin.id, userId)

  // Cascades to every application, tag, contact, interview, and stage event
  // that user owns — onDelete: Cascade is set on each relation in schema.prisma.
  await prisma.user.delete({ where: { id: userId } })
  revalidatePath('/admin')
}
