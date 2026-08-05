'use server'

import { revalidatePath } from 'next/cache'
import { getActiveUser } from '@/lib/auth'
import { moveStage, StageTransitionError } from '@/lib/applications'

export type MoveResult = { ok: true } | { ok: false; error: string }

/**
 * Called directly from the board's drag handler, not through a <form> — so a
 * redirect from requireUser() would be the wrong failure mode here. Return an
 * error instead and let the client roll the card back.
 */
export async function moveApplicationStage(
  applicationId: string,
  toStage: string,
  note?: string,
): Promise<MoveResult> {
  const user = await getActiveUser()
  if (!user) return { ok: false, error: 'Your session expired — sign in again.' }

  try {
    await moveStage({ userId: user.id, applicationId, toStage, note: note ?? null })
  } catch (error) {
    if (error instanceof StageTransitionError) {
      return { ok: false, error: error.message }
    }
    throw error
  }

  revalidatePath('/applications')
  revalidatePath(`/applications/${applicationId}`)
  revalidatePath('/')
  return { ok: true }
}
