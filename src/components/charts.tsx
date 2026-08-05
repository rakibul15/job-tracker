import { format, parse } from 'date-fns'
import { STAGE_LABELS, type Stage } from '@/lib/stages'
import type { FunnelStep, MonthlyPoint, SourceStat } from '@/lib/analytics'

const pct = (value: number) => `${Math.round(value * 100)}%`

/**
 * Ordinal bars — one hue, getting darker as the funnel narrows. Counts and
 * conversion sit beside the bar as direct labels, so nothing depends on
 * reading a bar length against an axis.
 *
 * The labels live outside the fill on purpose: the ramp spans a wide lightness
 * range, so no single label color would stay readable on every step.
 */
export function FunnelChart({ steps }: { steps: FunnelStep[] }) {
  const widest = Math.max(...steps.map((step) => step.reached), 1)

  return (
    <ol className="viz space-y-2.5">
      {steps.map((step, index) => (
        <li
          key={step.stage}
          className="grid grid-cols-[5.5rem_1fr_2.5rem_3rem] items-center gap-3"
        >
          <span className="text-sm text-muted">{STAGE_LABELS[step.stage]}</span>

          <span className="relative block h-4 rounded-sm bg-[var(--track)]">
            <span
              className="absolute inset-y-0 left-0 rounded-sm"
              style={{
                width: `${Math.max((step.reached / widest) * 100, 2)}%`,
                background: `var(--funnel-${index + 1})`,
              }}
            />
          </span>

          <span className="text-right text-sm font-medium tabular-nums">
            {step.reached}
          </span>

          <span className="text-right text-xs tabular-nums text-muted">
            {step.conversion === null ? '—' : pct(step.conversion)}
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * The table *is* the chart here — the bar is a reading aid inside a cell, so
 * the numbers stay available to screen readers and to anyone who just wants
 * the figures.
 */
export function SourceTable({ stats }: { stats: SourceStat[] }) {
  const best = Math.max(...stats.map((stat) => stat.replyRate), 0.01)

  return (
    <div className="viz overflow-x-auto">
      <table className="w-full min-w-[34rem] text-sm">
        <thead>
          <tr className="border-b border-subtle text-left text-xs uppercase tracking-wide text-muted">
            <th className="py-2 font-medium">Source</th>
            <th className="py-2 text-right font-medium">Applied</th>
            <th className="py-2 text-right font-medium">Replied</th>
            <th className="py-2 text-right font-medium">Offers</th>
            <th className="w-1/3 py-2 pl-4 font-medium">Reply rate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[color:var(--border-subtle)]">
          {stats.map((stat) => (
            <tr key={stat.source}>
              <td className="py-2.5 font-medium capitalize">{stat.source}</td>
              <td className="py-2.5 text-right tabular-nums text-muted">
                {stat.applied}
              </td>
              <td className="py-2.5 text-right tabular-nums text-muted">
                {stat.replied}
              </td>
              <td className="py-2.5 text-right tabular-nums text-muted">
                {stat.offers}
              </td>
              <td className="py-2.5 pl-4">
                <span className="flex items-center gap-2">
                  <span className="relative h-2.5 flex-1 rounded-sm bg-[var(--track)]">
                    <span
                      className="absolute inset-y-0 left-0 rounded-sm bg-[var(--series-1)]"
                      style={{ width: `${(stat.replyRate / best) * 100}%` }}
                    />
                  </span>
                  <span className="w-10 text-right text-xs font-medium tabular-nums">
                    {pct(stat.replyRate)}
                  </span>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function StageDurationChart({
  data,
}: {
  data: { stage: string; days: number; samples: number }[]
}) {
  const longest = Math.max(...data.map((row) => row.days), 1)

  return (
    <ul className="viz space-y-2.5">
      {data.map((row) => (
        <li key={row.stage} className="grid grid-cols-[6rem_1fr_5rem] items-center gap-3">
          <span className="text-sm text-muted">
            {STAGE_LABELS[row.stage as Stage]}
          </span>
          <span className="relative block h-2.5 rounded-sm bg-[var(--track)]">
            <span
              className="absolute inset-y-0 left-0 rounded-sm bg-[var(--series-1)]"
              style={{ width: `${(row.days / longest) * 100}%` }}
            />
          </span>
          <span className="text-right text-xs tabular-nums text-muted">
            {row.days.toFixed(1)}d
            <span className="ml-1 opacity-60">n={row.samples}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * Two series on one scale — both are counts of applications, so a shared axis
 * is honest here. (A rate and a count would need two charts, not two axes.)
 */
export function TrendChart({ points }: { points: MonthlyPoint[] }) {
  const tallest = Math.max(...points.map((point) => point.applied), 1)

  return (
    <div className="viz">
      <div className="mb-4 flex items-center gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--series-1)]" />
          Applied
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--series-2)]" />
          Got a reply
        </span>
      </div>

      <div className="flex items-end gap-3">
        {points.map((point) => (
          <div key={point.month} className="group flex flex-1 flex-col items-center gap-2">
            {/* Definite height on this row — the bars size themselves as a
                percentage of it, which needs a resolved parent height. */}
            <div className="flex h-40 w-full items-end justify-center gap-[2px]">
              <span
                title={`${point.applied} applied`}
                className="w-1/2 max-w-6 rounded-t-sm bg-[var(--series-1)] transition-opacity group-hover:opacity-80"
                style={{ height: `${(point.applied / tallest) * 100}%` }}
              />
              <span
                title={`${point.replied} replied`}
                className="w-1/2 max-w-6 rounded-t-sm bg-[var(--series-2)] transition-opacity group-hover:opacity-80"
                style={{ height: `${(point.replied / tallest) * 100}%` }}
              />
            </div>
            <span className="text-xs text-muted">
              {format(parse(point.month, 'yyyy-MM', new Date()), 'MMM')}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
