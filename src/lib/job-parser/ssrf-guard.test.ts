import dns from 'node:dns'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UnsafeUrlError, assertPublicHost } from './ssrf-guard'

type Address = { address: string; family: number }

function resolvesTo(...addresses: Address[]) {
  return vi
    .spyOn(dns.promises, 'lookup')
    .mockResolvedValue(addresses as never)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('assertPublicHost', () => {
  it('lets a public host through', async () => {
    resolvesTo({ address: '93.184.216.34', family: 4 })
    await expect(assertPublicHost(new URL('https://jobs.example.com/1'))).resolves.toBeUndefined()
  })

  it('rejects non-http protocols before any DNS lookup', async () => {
    const lookup = resolvesTo({ address: '93.184.216.34', family: 4 })
    await expect(assertPublicHost(new URL('file:///etc/passwd'))).rejects.toBeInstanceOf(
      UnsafeUrlError,
    )
    expect(lookup).not.toHaveBeenCalled()
  })

  it('rejects localhost by name', async () => {
    await expect(assertPublicHost(new URL('http://localhost:3000'))).rejects.toBeInstanceOf(
      UnsafeUrlError,
    )
  })

  it.each([
    ['loopback', '127.0.0.1'],
    ['private LAN', '192.168.1.10'],
    ['private 10/8', '10.0.0.5'],
    ['cloud metadata', '169.254.169.254'],
    ['carrier-grade NAT', '100.64.0.1'],
  ])('rejects a host that resolves to %s (%s)', async (_label, address) => {
    resolvesTo({ address, family: 4 })
    await expect(assertPublicHost(new URL('https://internal.example.com'))).rejects.toThrow(
      'private address',
    )
  })

  it('rejects private IPv6, including IPv4-mapped addresses', async () => {
    resolvesTo({ address: '::1', family: 6 })
    await expect(assertPublicHost(new URL('https://a.example.com'))).rejects.toThrow()

    vi.restoreAllMocks()
    resolvesTo({ address: '::ffff:192.168.0.1', family: 6 })
    await expect(assertPublicHost(new URL('https://b.example.com'))).rejects.toThrow()
  })

  it('rejects when any one of several addresses is private', async () => {
    resolvesTo({ address: '93.184.216.34', family: 4 }, { address: '10.1.2.3', family: 4 })
    await expect(assertPublicHost(new URL('https://mixed.example.com'))).rejects.toThrow(
      'private address',
    )
  })

  it('fails closed when DNS lookup fails', async () => {
    vi.spyOn(dns.promises, 'lookup').mockRejectedValue(new Error('ENOTFOUND'))
    await expect(assertPublicHost(new URL('https://nope.example.com'))).rejects.toThrow(
      "Couldn't resolve",
    )
  })
})
