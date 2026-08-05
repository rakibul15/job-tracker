'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { formatDistanceToNow } from 'date-fns'
import { STAGE_LABELS, TERMINAL_STAGES, canTransition, type Stage } from '@/lib/stages'
import { moveApplicationStage } from './actions'

export type BoardApplication = {
  id: string
  company: string
  role: string
  location: string | null
  source: string
  stage: string
  salaryMin: number | null
  salaryMax: number | null
  lastActivityAt: string
  interviewCount: number
}

// Ghosted and withdrawn aren't columns here — ghosted is computed from
// inactivity rather than dragged into, and withdrawn is rare enough that a
// dedicated column would mostly sit empty. Both are still visible in the
// table view.
const BOARD_COLUMNS: Stage[] = [
  'saved',
  'applied',
  'screening',
  'technical',
  'final',
  'offer',
  'rejected',
]

type Groups = Map<Stage, BoardApplication[]>

function groupByStage(applications: BoardApplication[]): Groups {
  const groups: Groups = new Map(BOARD_COLUMNS.map((stage) => [stage, []]))
  for (const application of applications) {
    const stage = application.stage as Stage
    groups.get(stage)?.push(application)
  }
  return groups
}

function moveCard(groups: Groups, cardId: string, from: Stage, to: Stage): Groups {
  const fromCards = groups.get(from) ?? []
  const card = fromCards.find((c) => c.id === cardId)
  if (!card) return groups

  const next: Groups = new Map(groups)
  next.set(from, fromCards.filter((c) => c.id !== cardId))
  next.set(to, [{ ...card, stage: to }, ...(next.get(to) ?? [])])
  return next
}

function findCard(groups: Groups, cardId: string) {
  for (const [stage, cards] of groups) {
    const card = cards.find((c) => c.id === cardId)
    if (card) return { card, stage }
  }
  return null
}

export function Board({ applications }: { applications: BoardApplication[] }) {
  const [groups, setGroups] = useState<Groups>(() => groupByStage(applications))
  const [activeId, setActiveId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [syncedApplications, setSyncedApplications] = useState(applications)

  // A new filter (or a background revalidate) hands us a fresh applications
  // array — reset local board state to match rather than let the two drift.
  // Adjusted during render, not in an effect: React re-runs this render
  // immediately with the new state before anything paints, so there's no
  // extra committed frame showing the stale board.
  if (applications !== syncedApplications) {
    setSyncedApplications(applications)
    setGroups(groupByStage(applications))
  }

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(timer)
  }, [toast])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  )

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id))
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveId(null)
    const { active, over } = event
    if (!over) return

    const cardId = String(active.id)
    const toStage = over.id as Stage
    const found = findCard(groups, cardId)
    if (!found) return
    const { stage: fromStage } = found

    if (fromStage === toStage) return
    if (!canTransition(fromStage, toStage)) {
      setToast(`${STAGE_LABELS[fromStage]} is closed — it can't be moved out of.`)
      return
    }

    const previous = groups
    setGroups((current) => moveCard(current, cardId, fromStage, toStage))

    const result = await moveApplicationStage(cardId, toStage)
    if (!result.ok) {
      setGroups(previous)
      setToast(result.error)
    }
  }

  const activeCard = activeId ? findCard(groups, activeId)?.card ?? null : null

  return (
    <DndContext
      // Without a stable id, dnd-kit numbers its aria-describedby elements
      // by mount order — a count that isn't guaranteed to match between the
      // server render and the client's, which React logs as a hydration
      // mismatch even though nothing is actually broken.
      id="applications-board"
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setActiveId(null)}
    >
      <div className="flex gap-4 overflow-x-auto pb-2">
        {BOARD_COLUMNS.map((stage) => (
          <Column key={stage} stage={stage} cards={groups.get(stage) ?? []} />
        ))}
      </div>

      <DragOverlay>
        {activeCard ? <CardView application={activeCard} overlay /> : null}
      </DragOverlay>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 rounded-lg border border-subtle bg-surface px-4 py-2 text-sm shadow-lg"
        >
          {toast}
        </div>
      )}
    </DndContext>
  )
}

function Column({ stage, cards }: { stage: Stage; cards: BoardApplication[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage })
  const locked = TERMINAL_STAGES.includes(stage)

  return (
    <div className="flex w-64 shrink-0 flex-col">
      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="text-sm font-semibold">{STAGE_LABELS[stage]}</h3>
        <span className="text-xs text-muted">{cards.length}</span>
      </div>

      <div
        ref={setNodeRef}
        className={`flex min-h-32 max-h-[65vh] flex-1 flex-col gap-2 overflow-y-auto rounded-lg border border-dashed p-2 transition-colors ${
          isOver ? 'border-slate-400 bg-background' : 'border-transparent'
        }`}
      >
        {cards.length === 0 && (
          <p className="px-1 py-2 text-xs text-muted">Nothing here.</p>
        )}
        {cards.map((card) => (
          <CardView key={card.id} application={card} draggable={!locked} />
        ))}
      </div>
    </div>
  )
}

function CardView({
  application,
  draggable = true,
  overlay = false,
}: {
  application: BoardApplication
  draggable?: boolean
  overlay?: boolean
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: application.id,
    disabled: !draggable,
  })

  return (
    <div
      ref={overlay ? undefined : setNodeRef}
      {...(overlay ? {} : attributes)}
      {...(overlay ? {} : listeners)}
      // The original card dims rather than moves with the pointer — DragOverlay
      // renders the floating copy, so animating both would double up the motion.
      className={`rounded-lg border border-subtle bg-surface p-3 text-sm shadow-sm ${
        draggable ? 'cursor-grab touch-none active:cursor-grabbing' : 'cursor-default opacity-75'
      } ${isDragging ? 'opacity-30' : ''} ${overlay ? 'shadow-lg' : ''}`}
    >
      {/* A plain click (under the sensor's 5px activation distance) never
          starts a drag, so the link still navigates; once a real drag
          activates, dnd-kit suppresses the click. */}
      <p className="truncate font-medium">
        <Link href={`/applications/${application.id}`} className="hover:underline">
          {application.company}
        </Link>
      </p>
      <p className="truncate text-xs text-muted">{application.role}</p>
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span className="capitalize">{application.source}</span>
        <span>{formatDistanceToNow(new Date(application.lastActivityAt))} ago</span>
      </div>
      {application.interviewCount > 0 && (
        <p className="mt-1.5 text-xs text-muted">
          {application.interviewCount} interview
          {application.interviewCount > 1 ? 's' : ''}
        </p>
      )}
    </div>
  )
}
