'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { getActiveUser } from '@/lib/auth'
import { prisma } from '@/lib/db'

/**
 * Every mutation here re-checks that the application belongs to the signed-in
 * user — the id in the URL is client-supplied, so "it rendered the page" is
 * not authorization.
 */
async function requireOwnedApplication(applicationId: string) {
  const user = await getActiveUser()
  if (!user) redirect('/login')

  const application = await prisma.application.findFirst({
    where: { id: applicationId, userId: user.id },
    select: { id: true },
  })
  if (!application) redirect('/applications')

  return applicationId
}

function refresh(applicationId: string) {
  revalidatePath(`/applications/${applicationId}`)
  revalidatePath('/applications')
  revalidatePath('/')
}

export async function addContactAction(applicationId: string, formData: FormData) {
  await requireOwnedApplication(applicationId)

  const name = String(formData.get('name') ?? '').trim()
  if (!name) return

  await prisma.contact.create({
    data: {
      applicationId,
      name,
      role: String(formData.get('role') ?? '').trim() || null,
      email: String(formData.get('email') ?? '').trim() || null,
      linkedinUrl: String(formData.get('linkedinUrl') ?? '').trim() || null,
    },
  })

  refresh(applicationId)
}

export async function addInterviewAction(applicationId: string, formData: FormData) {
  await requireOwnedApplication(applicationId)

  const scheduledAtRaw = String(formData.get('scheduledAt') ?? '')
  const scheduledAt = new Date(scheduledAtRaw)
  if (Number.isNaN(scheduledAt.getTime())) return

  const durationRaw = Number(formData.get('durationMin'))

  await prisma.$transaction([
    prisma.interview.create({
      data: {
        applicationId,
        type: String(formData.get('type') ?? 'screening'),
        scheduledAt,
        durationMin:
          Number.isFinite(durationRaw) && durationRaw > 0 ? Math.round(durationRaw) : null,
        interviewer: String(formData.get('interviewer') ?? '').trim() || null,
        prepNotes: String(formData.get('prepNotes') ?? '').trim() || null,
      },
    }),
    // Scheduling an interview is a sign of life — it should reset the
    // "quiet for N days" clock on the dashboard.
    prisma.application.update({
      where: { id: applicationId },
      data: { lastActivityAt: new Date() },
    }),
  ])

  refresh(applicationId)
}

const INTERVIEW_OUTCOMES = ['pending', 'passed', 'failed', 'cancelled']

export async function setInterviewOutcomeAction(interviewId: string, formData: FormData) {
  const user = await getActiveUser()
  if (!user) redirect('/login')

  const outcome = String(formData.get('outcome') ?? '')
  if (!INTERVIEW_OUTCOMES.includes(outcome)) return

  // Scope the write through the relation — an interview id from another
  // user's application simply won't match.
  const { count } = await prisma.interview.updateMany({
    where: { id: interviewId, application: { userId: user.id } },
    data: { outcome },
  })
  if (count === 0) return

  const interview = await prisma.interview.findUnique({
    where: { id: interviewId },
    select: { applicationId: true },
  })
  if (interview) refresh(interview.applicationId)
}

export async function saveNotesAction(applicationId: string, formData: FormData) {
  await requireOwnedApplication(applicationId)

  await prisma.application.update({
    where: { id: applicationId },
    data: { notes: String(formData.get('notes') ?? '').trim() || null },
  })

  refresh(applicationId)
}

export async function setArchivedAction(applicationId: string, archived: boolean) {
  await requireOwnedApplication(applicationId)

  await prisma.application.update({
    where: { id: applicationId },
    data: { archived },
  })

  refresh(applicationId)
}
