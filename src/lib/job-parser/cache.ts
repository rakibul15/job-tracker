import crypto from 'node:crypto'
import { prisma } from '@/lib/db'
import type { ParsedJob } from './types'

function hashUrl(url: string): string {
  return crypto.createHash('sha256').update(url).digest('hex')
}

export async function getCachedParse(url: string): Promise<ParsedJob | null> {
  const cached = await prisma.parsedJobCache.findUnique({ where: { urlHash: hashUrl(url) } })
  if (!cached) return null

  try {
    return JSON.parse(cached.payload) as ParsedJob
  } catch {
    return null // corrupt cache row — treat as a miss, re-parse
  }
}

export async function setCachedParse(url: string, data: ParsedJob): Promise<void> {
  const urlHash = hashUrl(url)
  await prisma.parsedJobCache.upsert({
    where: { urlHash },
    create: { urlHash, url, payload: JSON.stringify(data) },
    update: { payload: JSON.stringify(data) },
  })
}
