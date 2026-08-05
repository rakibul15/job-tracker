import { requireUser } from '@/lib/auth'
import {
  getFunnel,
  getMonthlyTrend,
  getSourceStats,
  getTimeMetrics,
} from '@/lib/analytics'
import { Card, EmptyState, StatTile } from '@/components/ui'
import {
  FunnelChart,
  SourceTable,
  StageDurationChart,
  TrendChart,
} from '@/components/charts'

export default async function AnalyticsPage() {
  const user = await requireUser()

  const [funnel, sources, timing, trend] = await Promise.all([
    getFunnel(user.id),
    getSourceStats(user.id),
    getTimeMetrics(user.id),
    getMonthlyTrend(user.id),
  ])

  // A 100% reply rate off three applications isn't a finding, it's noise —
  // only channels with enough volume are allowed to headline.
  const MIN_SAMPLE = 8

  const comparable = sources.filter((source) => source.applied >= MIN_SAMPLE)
  const best = [...comparable].sort((a, b) => b.replyRate - a.replyRate)[0]
  const busiest = [...comparable].sort((a, b) => b.applied - a.applied)[0]

  // Only worth calling out when the channel you lean on isn't the one that
  // actually answers.
  const mismatch =
    best && busiest && best.source !== busiest.source &&
    best.replyRate - busiest.replyRate >= 0.15

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Analytics</h1>
        <p className="mt-1 text-sm text-muted">
          Built from every recorded stage change, not just where things stand today.
        </p>
      </div>

      {mismatch && (
        <p className="rounded-lg border border-subtle bg-surface px-4 py-3 text-sm">
          Most of your applications go through{' '}
          <span className="font-medium capitalize">{busiest.source}</span> (
          {busiest.applied}, {Math.round(busiest.replyRate * 100)}% reply), but{' '}
          <span className="font-medium capitalize">{best.source}</span> answers{' '}
          <span className="font-medium">
            {Math.round(best.replyRate * 100)}%
          </span>{' '}
          of the time.
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Funnel"
          action={<span className="text-xs text-muted">ever reached</span>}
        >
          <FunnelChart steps={funnel} />
        </Card>

        <Card title="Where applications come from">
          {sources.length === 0 ? (
            <EmptyState>Nothing applied yet.</EmptyState>
          ) : (
            <SourceTable stats={sources} />
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <StatTile
          label="Avg first response"
          value={
            timing.avgDaysToFirstResponse === null
              ? '—'
              : `${timing.avgDaysToFirstResponse.toFixed(1)} days`
          }
          hint="from applying to any movement"
        />

        <Card title="Time spent in each stage" className="lg:col-span-2">
          {timing.avgDaysInStage.length === 0 ? (
            <EmptyState>Not enough history yet.</EmptyState>
          ) : (
            <StageDurationChart data={timing.avgDaysInStage} />
          )}
        </Card>
      </div>

      <Card title="Monthly volume">
        {trend.length === 0 ? (
          <EmptyState>No applications yet.</EmptyState>
        ) : (
          <TrendChart points={trend} />
        )}
      </Card>
    </div>
  )
}
