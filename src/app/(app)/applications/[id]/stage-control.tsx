'use client'

import { useState, useTransition } from 'react'
import {
  STAGES,
  STAGE_LABELS,
  TERMINAL_STAGES,
  type Stage,
} from '@/lib/stages'
import { moveApplicationStage } from '../actions'

/**
 * Unlike the board (which hides Ghosted/Withdrawn as drop targets), the
 * detail page offers every stage — this is exactly where you'd mark an
 * application withdrawn.
 */
export function StageControl({
  applicationId,
  currentStage,
}: {
  applicationId: string
  currentStage: Stage
}) {
  const [target, setTarget] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  if (TERMINAL_STAGES.includes(currentStage)) {
    return (
      <p className="text-sm text-muted">
        This application is closed — {STAGE_LABELS[currentStage].toLowerCase()} is a
        final stage.
      </p>
    )
  }

  function submit() {
    if (!target) return
    setError(null)
    startTransition(async () => {
      const result = await moveApplicationStage(
        applicationId,
        target,
        note.trim() || undefined,
      )
      if (!result.ok) {
        setError(result.error)
        return
      }
      setTarget('')
      setNote('')
    })
  }

  const options = STAGES.filter((stage) => stage !== currentStage)

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <select
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          className="rounded-md border border-subtle bg-background px-2.5 py-1.5 text-sm outline-none"
        >
          <option value="">Move to…</option>
          {options.map((stage) => (
            <option key={stage} value={stage}>
              {STAGE_LABELS[stage]}
            </option>
          ))}
        </select>

        <input
          type="text"
          placeholder="Note (optional)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="min-w-40 flex-1 rounded-md border border-subtle bg-background px-2.5 py-1.5 text-sm outline-none"
        />

        <button
          type="button"
          onClick={submit}
          disabled={isPending || !target}
          className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          {isPending ? 'Moving…' : 'Move'}
        </button>
      </div>

      {error && <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  )
}
