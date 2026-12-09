import { describe, expect, it, vi } from 'vitest'

// index.ts pulls in the URL cache, which needs a database. URL normalization
// doesn't, so the client is stubbed out.
vi.mock('@/lib/db', () => ({ prisma: {} }))

const { normalizeJobUrl } = await import('./index')

describe('normalizeJobUrl', () => {
  it('turns a LinkedIn feed link into the public job page', () => {
    const url = new URL('https://www.linkedin.com/jobs/collections/recommended/?currentJobId=4012345678')
    expect(normalizeJobUrl(url).toString()).toBe('https://www.linkedin.com/jobs/view/4012345678')
  })

  it('handles LinkedIn subdomains', () => {
    const url = new URL('https://bd.linkedin.com/jobs/search/?currentJobId=42')
    expect(normalizeJobUrl(url).toString()).toBe('https://www.linkedin.com/jobs/view/42')
  })

  it('leaves a non-numeric job id alone', () => {
    const url = new URL('https://www.linkedin.com/jobs/search/?currentJobId=abc')
    expect(normalizeJobUrl(url)).toBe(url)
  })

  it('does not touch look-alike domains or other sites', () => {
    const fake = new URL('https://notlinkedin.com/jobs?currentJobId=42')
    const other = new URL('https://boards.greenhouse.io/acme/jobs/1')
    expect(normalizeJobUrl(fake)).toBe(fake)
    expect(normalizeJobUrl(other)).toBe(other)
  })
})
