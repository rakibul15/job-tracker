import { fetchJobPageHtml } from './fetch-page'
import { extractJobFromHtml } from './extract'
import { getCachedParse, setCachedParse } from './cache'
import type { ParsedJob } from './types'

export { UnsafeUrlError } from './ssrf-guard'
export { FetchFailedError } from './fetch-page'
export type { ParsedJob } from './types'

/**
 * Some sites have a URL form people actually copy and a different URL form
 * that works without a login. LinkedIn is the big one: feed/collection links
 * (`/jobs/collections/...?currentJobId=123`) sit behind the login wall, but
 * the same id at `/jobs/view/123` is a public page.
 */
export function normalizeJobUrl(url: URL): URL {
  if (/(^|\.)linkedin\.com$/i.test(url.hostname)) {
    const jobId = url.searchParams.get('currentJobId')
    if (jobId && /^\d+$/.test(jobId)) {
      return new URL(`https://www.linkedin.com/jobs/view/${jobId}`)
    }
  }
  return url
}

/**
 * Fetch + parse a job posting URL, caching the result by URL hash so pasting
 * the same link twice doesn't re-fetch and re-parse it. The cache is keyed by
 * the normalized URL, so a feed link and its public form share one entry.
 */
export async function parseJobPosting(url: string): Promise<ParsedJob> {
  const normalized = normalizeJobUrl(new URL(url)).toString()

  const cached = await getCachedParse(normalized)
  if (cached) return cached

  const html = await fetchJobPageHtml(normalized)
  const parsed = extractJobFromHtml(html)
  await setCachedParse(normalized, parsed)
  return parsed
}
