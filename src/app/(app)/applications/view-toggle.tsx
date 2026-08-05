'use client'

import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'applications-view'
// localStorage's own `storage` event only fires in *other* tabs, not the one
// that made the change — this is what select() fires so the toggle in this
// tab re-renders too.
const CHANGE_EVENT = 'applications-view-change'
type View = 'table' | 'board'

function subscribe(callback: () => void) {
  window.addEventListener(CHANGE_EVENT, callback)
  return () => window.removeEventListener(CHANGE_EVENT, callback)
}

function getSnapshot(): View {
  return window.localStorage.getItem(STORAGE_KEY) === 'board' ? 'board' : 'table'
}

// The server has no localStorage — render 'table' there. useSyncExternalStore
// then reconciles to the real client value on the very first client render,
// with no post-mount effect and no extra re-render to get there.
function getServerSnapshot(): View {
  return 'table'
}

/**
 * Both slots are server-rendered up front and swapped with CSS `hidden` —
 * not a conditional render — so toggling never re-fetches or remounts the
 * board (losing its drag state) and there's nothing to flash in from the
 * server on the very first paint.
 */
export function ViewToggle({
  table,
  board,
}: {
  table: React.ReactNode
  board: React.ReactNode
}) {
  const view = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  function select(next: View) {
    window.localStorage.setItem(STORAGE_KEY, next)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return (
    <div>
      <div className="mb-4 inline-flex rounded-md border border-subtle p-0.5 text-sm">
        {(['table', 'board'] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => select(option)}
            aria-pressed={view === option}
            className={`rounded px-3 py-1 capitalize transition ${
              view === option ? 'bg-background font-medium' : 'text-muted hover:text-foreground'
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      <div hidden={view !== 'table'}>{table}</div>
      <div hidden={view !== 'board'}>{board}</div>
    </div>
  )
}
