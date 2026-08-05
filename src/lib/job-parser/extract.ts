import { EMPTY_PARSED_JOB, type ParsedJob } from './types'

/**
 * Extraction passes, in order of reliability:
 *
 * 1. JSON-LD `JobPosting` — a schema.org block most job boards embed
 *    specifically for Google's job search, giving structured fields
 *    directly. No LLM needed for the majority of postings.
 * 2. bdjobs.com's Angular transfer-state — no JSON-LD, but the Angular app
 *    embeds its own API response as JSON for hydration. Worth a dedicated
 *    pass since it's the dominant Bangladeshi job board.
 * 3. Open Graph / <title> — a best-effort guess when there's no
 *    structured data at all (a small company's own careers page, say).
 */
export function extractJobFromHtml(html: string): ParsedJob {
  const fromJsonLd = extractFromJsonLd(html)
  if (fromJsonLd && (fromJsonLd.role || fromJsonLd.company)) return fromJsonLd

  const fromBdjobs = extractFromBdjobsState(html)
  if (fromBdjobs && (fromBdjobs.role || fromBdjobs.company)) return fromBdjobs

  return extractFromMetaTags(html)
}

function extractFromJsonLd(html: string): ParsedJob | null {
  const scripts = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )

  for (const match of scripts) {
    let parsed: unknown
    try {
      parsed = JSON.parse(match[1])
    } catch {
      continue // malformed JSON-LD is common enough to just skip, not fail on
    }

    const posting = flattenJsonLd(parsed).find((node) => hasType(node, 'JobPosting'))
    if (posting) return jobPostingToParsedJob(posting)
  }

  return null
}

function flattenJsonLd(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(flattenJsonLd)
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    if (Array.isArray(obj['@graph'])) return flattenJsonLd(obj['@graph'])
    return [obj]
  }
  return []
}

function hasType(node: Record<string, unknown>, type: string): boolean {
  const t = node['@type']
  return t === type || (Array.isArray(t) && t.includes(type))
}

function jobPostingToParsedJob(node: Record<string, unknown>): ParsedJob {
  const role = typeof node.title === 'string' ? node.title.trim() : null
  const company = extractOrgName(node.hiringOrganization)
  const isRemote = node.jobLocationType === 'TELECOMMUTE'
  const location = extractLocation(node.jobLocation) ?? (isRemote ? 'Remote' : null)
  const salary = extractSalary(node.baseSalary)

  return {
    company,
    role,
    location,
    isRemote,
    salaryMin: salary.min,
    salaryMax: salary.max,
    currency: salary.currency,
  }
}

function extractOrgName(org: unknown): string | null {
  if (typeof org === 'string') return org.trim()
  if (org && typeof org === 'object' && typeof (org as Record<string, unknown>).name === 'string') {
    return ((org as Record<string, unknown>).name as string).trim()
  }
  return null
}

function extractLocation(jobLocation: unknown): string | null {
  const first = Array.isArray(jobLocation) ? jobLocation[0] : jobLocation
  if (!first || typeof first !== 'object') return null

  const address = (first as Record<string, unknown>).address
  if (!address || typeof address !== 'object') return null

  const a = address as Record<string, unknown>
  const parts = [a.addressLocality, a.addressRegion, a.addressCountry].filter(
    (part): part is string => typeof part === 'string' && part.length > 0,
  )
  return parts.length > 0 ? parts.join(', ') : null
}

function extractSalary(
  baseSalary: unknown,
): { min: number | null; max: number | null; currency: string | null } {
  if (!baseSalary || typeof baseSalary !== 'object') {
    return { min: null, max: null, currency: null }
  }

  const obj = baseSalary as Record<string, unknown>
  const currency = typeof obj.currency === 'string' ? obj.currency : null
  const value = obj.value

  if (value && typeof value === 'object') {
    const v = value as Record<string, unknown>
    const min = typeof v.minValue === 'number' ? v.minValue : null
    const max =
      typeof v.maxValue === 'number' ? v.maxValue : typeof v.value === 'number' ? v.value : null
    return { min, max, currency }
  }

  return { min: null, max: null, currency }
}

// bdjobs.com is an Angular app — no JSON-LD, but Angular Universal embeds the
// page's own API response as JSON (in a <script id="ng-state"> tag) so the
// client can hydrate without re-fetching. That blob has the real job fields
// under a randomly-numbered top-level key that changes per request, so we
// have to search for the shape rather than address it directly.
function extractFromBdjobsState(html: string): ParsedJob | null {
  const match = html.match(
    /<script id="ng-state" type="application\/json">([\s\S]*?)<\/script>/i,
  )
  if (!match) return null

  let state: unknown
  try {
    state = JSON.parse(match[1])
  } catch {
    return null
  }

  const job = findBdjobsPayload(state)
  if (!job) return null

  // "CompnayName" is bdjobs' own field name, typo included — not ours.
  const company =
    typeof job.CompnayName === 'string' ? job.CompnayName.replace(/\.\s*$/, '').trim() : null
  const role = typeof job.JobTitle === 'string' ? job.JobTitle.trim() : null
  const location = typeof job.JobLocation === 'string' ? job.JobLocation.trim() : null
  const workPlace = typeof job.JobWorkPlace === 'string' ? job.JobWorkPlace : ''
  const isRemote = /work from home|remote/i.test(workPlace) || /anywhere/i.test(location ?? '')

  const min = Number(job.JobSalaryMinSalary)
  const max = Number(job.JobSalaryMaxSalary)
  // "0"/"0" means "Negotiable", not "free" — only trust it above zero.
  const hasSalary = (Number.isFinite(min) && min > 0) || (Number.isFinite(max) && max > 0)

  return {
    company,
    role,
    location,
    isRemote,
    salaryMin: hasSalary && min > 0 ? min : null,
    salaryMax: hasSalary && max > 0 ? max : null,
    currency: hasSalary ? 'BDT' : null,
  }
}

function findBdjobsPayload(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 6 || !node || typeof node !== 'object') return null

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findBdjobsPayload(item, depth + 1)
      if (found) return found
    }
    return null
  }

  const obj = node as Record<string, unknown>
  if (typeof obj.JobTitle === 'string' && ('CompnayName' in obj || 'JobLocation' in obj)) {
    return obj
  }

  for (const value of Object.values(obj)) {
    const found = findBdjobsPayload(value, depth + 1)
    if (found) return found
  }

  return null
}

function extractFromMetaTags(html: string): ParsedJob {
  const title = matchMeta(html, 'og:title') ?? matchTag(html, 'title')

  // LinkedIn has no JobPosting JSON-LD, but its og:title is a fixed
  // template: "{Company} hiring {Role} in {Location} | LinkedIn" — worth
  // matching specifically since job hunts lean on LinkedIn heavily.
  const linkedIn = title ? extractFromLinkedInTitle(title) : null
  if (linkedIn) {
    const description = matchMeta(html, 'og:description') ?? ''
    return {
      ...EMPTY_PARSED_JOB,
      ...linkedIn,
      isRemote: /\bremote\b/i.test(description),
    }
  }

  const guess = title ? splitTitleGuess(title) : { role: null, company: null }
  const siteName = matchMeta(html, 'og:site_name')

  // A title with no " at " / " - " / " | " separator usually means the tag
  // wasn't set per-job at all — it's just the portal's own branding ("Acme
  // Careers"), common on small companies' own SSR'd career pages. When that
  // happens and the page has exactly one <h1>, that heading is a far more
  // specific signal for the real job title than the generic tag.
  if (!guess.company) {
    const h1 = extractSingleH1(html)
    if (h1) {
      return {
        ...EMPTY_PARSED_JOB,
        role: h1,
        company: cleanCareerPortalName(siteName ?? title),
      }
    }
  }

  return {
    ...EMPTY_PARSED_JOB,
    role: guess.role,
    company: guess.company ?? siteName,
  }
}

function extractFromLinkedInTitle(
  title: string,
): { company: string; role: string; location: string } | null {
  const match = title.match(/^(.+?) hiring (.+?) in (.+?)\s*\|\s*LinkedIn$/i)
  if (!match) return null
  return { company: match[1].trim(), role: match[2].trim(), location: match[3].trim() }
}

// Only trust this when the page has exactly one <h1> — two or more means we
// can't tell which is the job title, and guessing wrong is worse than
// leaving the field blank for the user to fill in.
function extractSingleH1(html: string): string | null {
  const matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)]
  if (matches.length !== 1) return null

  const text = matches[0][1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return text ? decodeHtmlEntities(text) : null
}

// "Acme Careers" / "Acme Jobs" / "Acme Career Portal" -> "Acme"
function cleanCareerPortalName(name: string | null): string | null {
  if (!name) return null
  // Longer, more specific suffixes first — "Careers Portal" must be stripped
  // whole, not left with a dangling "Portal" after a bare "careers?" match.
  const cleaned = name
    .replace(/\s+(careers?\s*portal|careers?|jobs?|hiring)\s*$/i, '')
    .trim()
  return cleaned || name
}

// Attribute order in `<meta>` tags isn't guaranteed (`content` before
// `property` is just as valid), so match the whole tag first and pull each
// attribute out of that — not one regex assuming a fixed order.
function matchMeta(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []

  for (const tag of tags) {
    const propMatch = tag.match(/(?:property|name)=["']([^"']+)["']/i)
    if (propMatch?.[1] !== key) continue

    const contentMatch = tag.match(/content=["']([^"']*)["']/i)
    if (contentMatch) return decodeHtmlEntities(contentMatch[1].trim())
  }

  return null
}

function matchTag(html: string, tag: string): string | null {
  const match = html.match(new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i'))
  return match ? decodeHtmlEntities(match[1].trim()) : null
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
}

// "Senior Frontend Engineer at Acme Inc" / "... - Acme Inc" / "... | Acme Inc"
function splitTitleGuess(title: string): { role: string | null; company: string | null } {
  for (const separator of [' at ', ' — ', ' - ', ' | ']) {
    const index = title.indexOf(separator)
    if (index > 0) {
      return {
        role: title.slice(0, index).trim(),
        company: title.slice(index + separator.length).trim(),
      }
    }
  }
  return { role: title, company: null }
}
