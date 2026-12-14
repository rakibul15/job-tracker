import { describe, expect, it } from 'vitest'
import { extractJobFromHtml } from './extract'

const page = (head: string, body = '') => `<html><head>${head}</head><body>${body}</body></html>`
const jsonLd = (data: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(data)}</script>`

describe('extractJobFromHtml: JSON-LD JobPosting', () => {
  it('reads role, company, location and salary range', () => {
    const html = page(
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: '  Senior Frontend Engineer ',
        hiringOrganization: { '@type': 'Organization', name: 'Acme' },
        jobLocation: {
          '@type': 'Place',
          address: { addressLocality: 'Berlin', addressCountry: 'DE' },
        },
        baseSalary: {
          currency: 'EUR',
          value: { minValue: 70000, maxValue: 90000 },
        },
      }),
    )

    expect(extractJobFromHtml(html)).toEqual({
      company: 'Acme',
      role: 'Senior Frontend Engineer',
      location: 'Berlin, DE',
      isRemote: false,
      salaryMin: 70000,
      salaryMax: 90000,
      currency: 'EUR',
    })
  })

  it('finds the posting inside an @graph and marks TELECOMMUTE as remote', () => {
    const html = page(
      jsonLd({
        '@graph': [
          { '@type': 'WebPage', name: 'Careers' },
          {
            '@type': ['JobPosting'],
            title: 'Frontend Engineer',
            hiringOrganization: 'Remote Co',
            jobLocationType: 'TELECOMMUTE',
          },
        ],
      }),
    )

    const job = extractJobFromHtml(html)
    expect(job.role).toBe('Frontend Engineer')
    expect(job.company).toBe('Remote Co')
    expect(job.isRemote).toBe(true)
    expect(job.location).toBe('Remote')
  })

  it('skips malformed JSON-LD instead of failing', () => {
    const html = page(
      '<script type="application/ld+json">{ not json</script>' +
        jsonLd({ '@type': 'JobPosting', title: 'Engineer', hiringOrganization: 'Acme' }),
    )
    expect(extractJobFromHtml(html).role).toBe('Engineer')
  })
})

describe('extractJobFromHtml: bdjobs.com transfer state', () => {
  const bdjobs = (job: Record<string, unknown>) =>
    page(
      `<script id="ng-state" type="application/json">${JSON.stringify({
        '123456': { body: { data: [job] } },
      })}</script>`,
    )

  it('finds the job under a random key and keeps bdjobs field names', () => {
    const job = extractJobFromHtml(
      bdjobs({
        JobTitle: 'React Developer',
        CompnayName: 'Dhaka Tech Ltd.',
        JobLocation: 'Dhaka',
        JobWorkPlace: 'Work from home',
        JobSalaryMinSalary: '80000',
        JobSalaryMaxSalary: '120000',
      }),
    )

    expect(job).toEqual({
      company: 'Dhaka Tech Ltd',
      role: 'React Developer',
      location: 'Dhaka',
      isRemote: true,
      salaryMin: 80000,
      salaryMax: 120000,
      currency: 'BDT',
    })
  })

  it('reads 0/0 salary as negotiable, not free', () => {
    const job = extractJobFromHtml(
      bdjobs({
        JobTitle: 'Frontend Developer',
        CompnayName: 'Acme',
        JobSalaryMinSalary: '0',
        JobSalaryMaxSalary: '0',
      }),
    )
    expect(job.salaryMin).toBeNull()
    expect(job.salaryMax).toBeNull()
    expect(job.currency).toBeNull()
  })
})

describe('extractJobFromHtml: meta tag fallbacks', () => {
  it('parses the LinkedIn og:title template', () => {
    const html = page(
      '<meta property="og:title" content="Acme hiring Senior Frontend Engineer in Berlin, Germany | LinkedIn">' +
        '<meta property="og:description" content="This is a remote role.">',
    )

    const job = extractJobFromHtml(html)
    expect(job.company).toBe('Acme')
    expect(job.role).toBe('Senior Frontend Engineer')
    expect(job.location).toBe('Berlin, Germany')
    expect(job.isRemote).toBe(true)
  })

  it('reads meta tags whatever the attribute order', () => {
    const html = page('<meta content="Frontend Engineer at Acme &amp; Co" property="og:title">')
    const job = extractJobFromHtml(html)
    expect(job.role).toBe('Frontend Engineer')
    expect(job.company).toBe('Acme & Co')
  })

  it('uses the single <h1> when the title is just portal branding', () => {
    const html = page(
      '<title>Acme Careers</title><meta property="og:site_name" content="Acme Careers Portal">',
      '<h1>Staff <span>Frontend</span> Engineer</h1>',
    )
    const job = extractJobFromHtml(html)
    expect(job.role).toBe('Staff Frontend Engineer')
    expect(job.company).toBe('Acme')
  })

  it('does not guess when there are several <h1>s', () => {
    const html = page('<title>Acme Careers</title>', '<h1>Jobs</h1><h1>Frontend Engineer</h1>')
    const job = extractJobFromHtml(html)
    expect(job.role).toBe('Acme Careers')
    expect(job.company).toBeNull()
  })
})
