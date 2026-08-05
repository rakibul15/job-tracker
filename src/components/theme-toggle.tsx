'use client'

import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'theme'
// localStorage's own `storage` event only fires in *other* tabs — this is
// what select() fires so the toggle in the current tab re-renders too.
const CHANGE_EVENT = 'theme-change'

type Theme = 'light' | 'dark' | 'system'

function getStoredTheme(): Theme {
  const stored = window.localStorage.getItem(STORAGE_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

function prefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

/**
 * The single place that writes `data-theme` to the DOM — called on every
 * user selection and on every live OS theme change while "system" is active,
 * so the two triggers can never disagree about how to resolve "system".
 */
function resolveAndApply(): void {
  const theme = getStoredTheme()
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark())
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light')
}

function subscribe(callback: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const handler = () => {
    resolveAndApply()
    callback()
  }
  window.addEventListener(CHANGE_EVENT, handler)
  media.addEventListener('change', handler)
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler)
    media.removeEventListener('change', handler)
  }
}

// The server has no localStorage or matchMedia — the bootstrap script in the
// root layout resolves and stamps the real value before this ever hydrates,
// so the mismatch between this and the DOM's actual attribute is harmless.
function getServerSnapshot(): Theme {
  return 'system'
}

const OPTIONS: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Auto' },
]

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getStoredTheme, getServerSnapshot)

  function select(next: Theme) {
    window.localStorage.setItem(STORAGE_KEY, next)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return (
    <div className="inline-flex rounded-md border border-subtle p-0.5 text-sm">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => select(option.value)}
          aria-pressed={theme === option.value}
          title={option.value === 'system' ? 'Match your system setting' : undefined}
          className={`rounded px-2.5 py-1 transition ${
            theme === option.value
              ? 'bg-background font-medium'
              : 'text-muted hover:text-foreground'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
