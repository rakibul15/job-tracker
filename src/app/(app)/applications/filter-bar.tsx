'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useTransition } from 'react'
import { STAGE_LABELS, type Stage } from '@/lib/stages'

/**
 * Filters live in the URL, not in component state — so the view is
 * shareable, survives a refresh, and the back button does what you expect.
 */
export function FilterBar({
  stages,
  sources,
}: {
  stages: Stage[]
  sources: string[]
}) {
  const router = useRouter()
  const params = useSearchParams()
  const [pending, startTransition] = useTransition()

  function update(key: string, value: string) {
    const next = new URLSearchParams(params.toString())
    if (value) next.set(key, value)
    else next.delete(key)

    startTransition(() => {
      router.replace(next.size ? `/applications?${next}` : '/applications')
    })
  }

  const hasFilters = params.size > 0
  const selectClass =
    'rounded-md border border-subtle bg-surface px-2.5 py-1.5 text-sm outline-none'

  return (
    <div
      className={`flex flex-wrap items-center gap-2 transition-opacity ${
        pending ? 'opacity-60' : ''
      }`}
    >
      <input
        type="search"
        placeholder="Search company, role, notes…"
        defaultValue={params.get('q') ?? ''}
        onChange={(event) => update('q', event.target.value)}
        className="w-56 rounded-md border border-subtle bg-surface px-3 py-1.5 text-sm outline-none"
      />

      <select
        value={params.get('stage') ?? ''}
        onChange={(event) => update('stage', event.target.value)}
        className={selectClass}
      >
        <option value="">All stages</option>
        {stages.map((stage) => (
          <option key={stage} value={stage}>
            {STAGE_LABELS[stage]}
          </option>
        ))}
      </select>

      <select
        value={params.get('source') ?? ''}
        onChange={(event) => update('source', event.target.value)}
        className={`${selectClass} capitalize`}
      >
        <option value="">All sources</option>
        {sources.map((source) => (
          <option key={source} value={source}>
            {source}
          </option>
        ))}
      </select>

      {hasFilters && (
        <button
          type="button"
          onClick={() => startTransition(() => router.replace('/applications'))}
          className="text-sm text-muted underline underline-offset-4"
        >
          Clear
        </button>
      )}
    </div>
  )
}
