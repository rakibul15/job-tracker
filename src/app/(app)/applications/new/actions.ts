'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getActiveUser } from '@/lib/auth'
import { createApplication } from '@/lib/applications'
import { isStage } from '@/lib/stages'
import {
  parseJobPosting,
  UnsafeUrlError,
  FetchFailedError,
  type ParsedJob,
} from '@/lib/job-parser'

export type ParseResult = { ok: true; data: ParsedJob } | { ok: false; error: string }

export async function parseJobUrlAction(rawUrl: string): Promise<ParseResult> {
  const user = await getActiveUser()
  if (!user) return { ok: false, error: 'Your session expired — sign in again.' }

  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return { ok: false, error: "That doesn't look like a valid URL." }
  }

  try {
    const data = await parseJobPosting(url.toString())
    if (!data.role && !data.company) {
      return {
        ok: false,
        error: "Couldn't find job details on that page — fill the fields in yourself.",
      }
    }
    return { ok: true, data }
  } catch (error) {
    if (error instanceof UnsafeUrlError || error instanceof FetchFailedError) {
      return { ok: false, error: error.message }
    }
    throw error
  }
}

export type CreateState = { error?: string } | undefined

function parseSalaryK(value: FormDataEntryValue | null): number | null {
  if (!value) return null
  const num = Number(String(value).trim())
  if (!Number.isFinite(num) || num <= 0) return null
  return Math.round(num * 1000)
}

export async function createApplicationAction(
  _prev: CreateState,
  formData: FormData,
): Promise<CreateState> {
  const user = await getActiveUser()
  if (!user) return { error: 'Your session expired — sign in again.' }

  const company = String(formData.get('company') ?? '').trim()
  const role = String(formData.get('role') ?? '').trim()
  if (!company || !role) return { error: 'Company and role are required.' }

  const stageRaw = String(formData.get('stage') ?? 'saved')
  const stage = isStage(stageRaw) ? stageRaw : 'saved'

  await createApplication({
    userId: user.id,
    company,
    role,
    jobUrl: String(formData.get('jobUrl') ?? '').trim() || null,
    source: String(formData.get('source') ?? 'direct'),
    location: String(formData.get('location') ?? '').trim() || null,
    isRemote: formData.get('isRemote') === 'on',
    salaryMin: parseSalaryK(formData.get('salaryMin')),
    salaryMax: parseSalaryK(formData.get('salaryMax')),
    currency: String(formData.get('currency') ?? 'USD'),
    stage,
    notes: String(formData.get('notes') ?? '').trim() || null,
  })

  revalidatePath('/applications')
  revalidatePath('/')
  redirect('/applications')
}
