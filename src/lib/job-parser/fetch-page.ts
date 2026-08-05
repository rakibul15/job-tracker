import { assertPublicHost } from './ssrf-guard'

export class FetchFailedError extends Error {}

const MAX_REDIRECTS = 3
const FETCH_TIMEOUT_MS = 8_000
const MAX_BYTES = 2 * 1024 * 1024 // 2MB — a job posting page has no business being bigger

/**
 * Fetches a page and returns its HTML, refusing anything that isn't a public
 * http(s) host. Redirects are followed manually (not via `redirect:
 * "follow"`) specifically so every hop gets the same host check — otherwise
 * a public URL that 302s to an internal one would sail straight through.
 */
export async function fetchJobPageHtml(rawUrl: string): Promise<string> {
  let current = new URL(rawUrl)

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublicHost(current)

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

    let response: Response
    try {
      response = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': 'JobTrackerBot/1.0 (+personal job application tracker)',
          accept: 'text/html',
        },
      })
    } catch {
      throw new FetchFailedError('Could not reach that page.')
    } finally {
      clearTimeout(timeout)
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) throw new FetchFailedError('That page redirected with no destination.')
      current = new URL(location, current)
      continue
    }

    if (response.status === 403 || response.status === 999) {
      // Sites with an aggressive bot-management layer (Cloudflare's
      // "challenge" response is the common one — Upwork and Toptal both do
      // this) reject every automated fetch, no matter the headers. There's
      // no honest fix on our end short of solving their challenge, which
      // isn't something to build — this is a platform wall, not a bug.
      throw new FetchFailedError(
        'This site blocks automated requests — paste the details in by hand.',
      )
    }

    if (response.status === 429) {
      throw new FetchFailedError('That site is rate-limiting requests — try again shortly.')
    }

    if (!response.ok) {
      throw new FetchFailedError(`That page responded with ${response.status}.`)
    }

    const contentType = response.headers.get('content-type') ?? ''
    if (!contentType.includes('text/html')) {
      throw new FetchFailedError("That URL isn't an HTML page.")
    }

    return readBounded(response, MAX_BYTES)
  }

  throw new FetchFailedError('Too many redirects.')
}

async function readBounded(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return response.text()

  const decoder = new TextDecoder()
  let received = 0
  let html = ''

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break

    received += value.byteLength
    if (received > maxBytes) {
      await reader.cancel()
      throw new FetchFailedError('That page was too large to read.')
    }
    html += decoder.decode(value, { stream: true })
  }

  return html
}
