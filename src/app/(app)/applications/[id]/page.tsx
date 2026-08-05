import Link from 'next/link'
import { notFound } from 'next/navigation'
import { format, formatDistanceToNow } from 'date-fns'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { STAGE_LABELS, type Stage } from '@/lib/stages'
import { Card, EmptyState, StageBadge } from '@/components/ui'
import { StageControl } from './stage-control'
import {
  addContactAction,
  addInterviewAction,
  saveNotesAction,
  setArchivedAction,
  setInterviewOutcomeAction,
} from './actions'

const INTERVIEW_TYPES = ['screening', 'technical', 'system_design', 'culture', 'final']

const OUTCOME_STYLES: Record<string, string> = {
  pending: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  passed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  failed: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
  cancelled: 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
}

const inputClass =
  'rounded-md border border-subtle bg-background px-2.5 py-1.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:focus:border-slate-500 dark:focus:ring-slate-700'

export default async function ApplicationDetailPage(props: {
  params: Promise<{ id: string }>
}) {
  const user = await requireUser()
  const { id } = await props.params

  const application = await prisma.application.findFirst({
    where: { id, userId: user.id },
    include: {
      stageEvents: { orderBy: { occurredAt: 'desc' } },
      contacts: { orderBy: { createdAt: 'asc' } },
      interviews: { orderBy: { scheduledAt: 'desc' } },
      tags: { include: { tag: true } },
    },
  })
  if (!application) notFound()

  const timeline = [
    ...application.stageEvents.map((event) => ({
      key: `stage-${event.id}`,
      at: event.occurredAt,
      kind: 'stage' as const,
      title: event.fromStage
        ? `${STAGE_LABELS[event.fromStage as Stage]} → ${STAGE_LABELS[event.toStage as Stage]}`
        : `Added as ${STAGE_LABELS[event.toStage as Stage]}`,
      detail: event.note,
    })),
    ...application.interviews.map((interview) => ({
      key: `interview-${interview.id}`,
      at: interview.scheduledAt,
      kind: 'interview' as const,
      title: `${interview.type.replace('_', ' ')} interview`,
      detail: [
        interview.durationMin ? `${interview.durationMin} min` : null,
        interview.interviewer ? `with ${interview.interviewer}` : null,
        interview.outcome !== 'pending' ? interview.outcome : null,
      ]
        .filter(Boolean)
        .join(' · '),
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime())

  const salary =
    application.salaryMin && application.salaryMax
      ? `${(application.salaryMin / 1000).toFixed(0)}–${(application.salaryMax / 1000).toFixed(0)}k ${application.currency}`
      : null

  return (
    <div className="space-y-6">
      <div>
        <Link href="/applications" className="text-sm text-muted hover:text-foreground">
          ← Applications
        </Link>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-3 text-xl font-semibold tracking-tight">
              {application.company}
              <StageBadge stage={application.stage as Stage} />
            </h1>
            <p className="mt-1 text-sm text-muted">{application.role}</p>
          </div>

          <form action={setArchivedAction.bind(null, application.id, !application.archived)}>
            <button
              type="submit"
              className="rounded-md border border-subtle px-3 py-1.5 text-sm transition hover:bg-background"
            >
              {application.archived ? 'Restore' : 'Archive'}
            </button>
          </form>
        </div>

        {application.archived && (
          <p className="mt-3 rounded-lg border border-subtle bg-surface px-4 py-2.5 text-sm text-muted">
            Archived — this application is hidden from the list and the board.
          </p>
        )}
      </div>

      <div className="grid gap-x-8 gap-y-2 rounded-xl border border-subtle bg-surface p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <Meta label="Source">
          <span className="capitalize">{application.source}</span>
        </Meta>
        <Meta label="Location">
          {application.location ?? '—'}
          {application.isRemote && ' · remote'}
        </Meta>
        <Meta label="Salary">{salary ?? '—'}</Meta>
        <Meta label="Applied">
          {application.appliedAt ? format(application.appliedAt, 'd MMM yyyy') : 'Not yet'}
        </Meta>
        <Meta label="Last activity">
          {formatDistanceToNow(application.lastActivityAt)} ago
        </Meta>
        <Meta label="Posting">
          {application.jobUrl ? (
            <a
              href={application.jobUrl}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4 hover:text-foreground"
            >
              Open link ↗
            </a>
          ) : (
            '—'
          )}
        </Meta>

        {application.tags.length > 0 && (
          <div className="sm:col-span-2 lg:col-span-3">
            <span className="mr-2 text-xs font-medium uppercase tracking-wide text-muted">
              Tags
            </span>
            {application.tags.map(({ tag }) => (
              <span
                key={tag.id}
                className="mr-1.5 inline-flex items-center gap-1.5 rounded-full border border-subtle px-2 py-0.5 text-xs"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: tag.color }}
                />
                {tag.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <Card title="Change stage">
        <StageControl
          applicationId={application.id}
          currentStage={application.stage as Stage}
        />
      </Card>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card title="Timeline" className="lg:col-span-3">
          {timeline.length === 0 ? (
            <EmptyState>No history yet.</EmptyState>
          ) : (
            <ol className="space-y-0">
              {timeline.map((item, index) => (
                <li key={item.key} className="relative flex gap-3 pb-5 last:pb-0">
                  {index < timeline.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute left-[5px] top-4 h-full w-px bg-[color:var(--border-subtle)]"
                    />
                  )}
                  <span
                    aria-hidden
                    className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ${
                      item.kind === 'interview'
                        ? 'bg-violet-400 dark:bg-violet-500'
                        : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium capitalize">{item.title}</p>
                    {item.detail && (
                      <p className="text-sm text-muted">{item.detail}</p>
                    )}
                    <p className="mt-0.5 text-xs text-muted">
                      {format(item.at, 'd MMM yyyy, HH:mm')} ·{' '}
                      {formatDistanceToNow(item.at)}{' '}
                      {item.at > new Date() ? 'from now' : 'ago'}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Contacts">
            {application.contacts.length === 0 ? (
              <EmptyState>No contacts yet.</EmptyState>
            ) : (
              <ul className="mb-4 divide-y divide-[color:var(--border-subtle)]">
                {application.contacts.map((contact) => (
                  <li key={contact.id} className="py-2.5 text-sm">
                    <p className="font-medium">
                      {contact.name}
                      {contact.role && (
                        <span className="ml-2 font-normal text-muted">{contact.role}</span>
                      )}
                    </p>
                    <p className="text-xs text-muted">
                      {[contact.email, contact.linkedinUrl].filter(Boolean).join(' · ') ||
                        '—'}
                    </p>
                  </li>
                ))}
              </ul>
            )}

            <form
              action={addContactAction.bind(null, application.id)}
              className="grid grid-cols-2 gap-2 border-t border-subtle pt-4"
            >
              <input name="name" placeholder="Name" required className={inputClass} />
              <input name="role" placeholder="Role (recruiter…)" className={inputClass} />
              <input
                name="email"
                type="email"
                placeholder="Email"
                className={`${inputClass} col-span-2`}
              />
              <button
                type="submit"
                className="col-span-2 rounded-md border border-subtle px-3 py-1.5 text-sm font-medium transition hover:bg-background"
              >
                Add contact
              </button>
            </form>
          </Card>

          <Card title="Interviews">
            {application.interviews.length === 0 ? (
              <EmptyState>No interviews yet.</EmptyState>
            ) : (
              <ul className="mb-4 divide-y divide-[color:var(--border-subtle)]">
                {application.interviews.map((interview) => (
                  <li key={interview.id} className="py-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-medium capitalize">
                        {interview.type.replace('_', ' ')}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${
                          OUTCOME_STYLES[interview.outcome] ?? OUTCOME_STYLES.pending
                        }`}
                      >
                        {interview.outcome}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      {format(interview.scheduledAt, 'd MMM yyyy, HH:mm')}
                      {interview.durationMin && ` · ${interview.durationMin} min`}
                      {interview.interviewer && ` · ${interview.interviewer}`}
                    </p>

                    {interview.outcome === 'pending' && (
                      <form
                        action={setInterviewOutcomeAction.bind(null, interview.id)}
                        className="mt-2 flex gap-2"
                      >
                        <select
                          name="outcome"
                          defaultValue="passed"
                          className="rounded-md border border-subtle bg-background px-2 py-1 text-xs outline-none"
                        >
                          <option value="passed">Passed</option>
                          <option value="failed">Failed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                        <button
                          type="submit"
                          className="rounded-md border border-subtle px-2 py-1 text-xs transition hover:bg-background"
                        >
                          Set outcome
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <form
              action={addInterviewAction.bind(null, application.id)}
              className="grid grid-cols-2 gap-2 border-t border-subtle pt-4"
            >
              <select name="type" className={inputClass}>
                {INTERVIEW_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type.replace('_', ' ')}
                  </option>
                ))}
              </select>
              <input
                name="durationMin"
                type="number"
                placeholder="Minutes"
                className={inputClass}
              />
              <input
                name="scheduledAt"
                type="datetime-local"
                required
                className={`${inputClass} col-span-2`}
              />
              <input
                name="interviewer"
                placeholder="Interviewer"
                className={`${inputClass} col-span-2`}
              />
              <button
                type="submit"
                className="col-span-2 rounded-md border border-subtle px-3 py-1.5 text-sm font-medium transition hover:bg-background"
              >
                Add interview
              </button>
            </form>
          </Card>
        </div>
      </div>

      <Card title="Notes">
        <form action={saveNotesAction.bind(null, application.id)} className="space-y-3">
          <textarea
            name="notes"
            rows={4}
            defaultValue={application.notes ?? ''}
            placeholder="Anything worth remembering about this one…"
            className={`${inputClass} w-full`}
          />
          <button
            type="submit"
            className="rounded-md border border-subtle px-3 py-1.5 text-sm font-medium transition hover:bg-background"
          >
            Save notes
          </button>
        </form>
      </Card>
    </div>
  )
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <p>
      <span className="mr-2 text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </span>
      {children}
    </p>
  )
}
