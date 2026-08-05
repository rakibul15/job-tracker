import dns from 'node:dns'

export class UnsafeUrlError extends Error {}

// Documented private/reserved IPv4 ranges (RFC 1918, 5735, 6598) — not an
// exhaustive IANA registry, but it covers what a job site would never
// legitimately resolve to: loopback, LAN space, and the cloud metadata
// endpoint at 169.254.169.254.
const PRIVATE_V4_RANGES: [string, number][] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, incl. cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.168.0.0', 16],
  ['198.18.0.0', 15], // benchmarking
  ['224.0.0.0', 4], // multicast and above
]

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) {
    return null
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function isPrivateIPv4(ip: string): boolean {
  const value = ipv4ToInt(ip)
  if (value === null) return true // unparsable — fail closed

  return PRIVATE_V4_RANGES.some(([base, bits]) => {
    const baseValue = ipv4ToInt(base)!
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0
    return (value & mask) === (baseValue & mask)
  })
}

function isPrivateIPv6(ip: string): boolean {
  const normalized = ip.toLowerCase()
  if (normalized === '::1' || normalized === '::') return true

  const firstGroup = parseInt(normalized.split(':')[0] || '0', 16) || 0
  if (firstGroup >= 0xfe80 && firstGroup <= 0xfebf) return true // link-local fe80::/10
  if (firstGroup >= 0xfc00 && firstGroup <= 0xfdff) return true // unique local fc00::/7

  if (normalized.startsWith('::ffff:')) {
    const embedded = normalized.slice('::ffff:'.length)
    if (embedded.includes('.')) return isPrivateIPv4(embedded)
  }

  return false
}

/**
 * Resolves the hostname and rejects it if any resolved address is private.
 * Doesn't protect against DNS rebinding (the address could legitimately
 * change between this check and the actual connection) — that needs
 * pinning the resolved IP into the socket, which the Fetch API doesn't
 * expose. Good enough to stop the common case: someone pasting
 * `http://localhost` or an internal hostname.
 */
export async function assertPublicHost(url: URL): Promise<void> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError('Only http:// and https:// URLs are supported.')
  }

  if (url.hostname === 'localhost') {
    throw new UnsafeUrlError('That URL points at a local address.')
  }

  let addresses
  try {
    addresses = await dns.promises.lookup(url.hostname, { all: true })
  } catch {
    throw new UnsafeUrlError("Couldn't resolve that host.")
  }

  for (const { address, family } of addresses) {
    const isPrivate = family === 4 ? isPrivateIPv4(address) : isPrivateIPv6(address)
    if (isPrivate) {
      throw new UnsafeUrlError('That URL points at a private address.')
    }
  }
}
