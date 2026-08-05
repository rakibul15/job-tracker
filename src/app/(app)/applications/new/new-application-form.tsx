'use client'

import { useActionState, useState, useTransition } from 'react'
import { useFormStatus } from 'react-dom'
import { STAGE_LABELS } from '@/lib/stages'
import { createApplicationAction, parseJobUrlAction, type CreateState } from './actions'

const SOURCES = ['linkedin', 'upwork', 'referral', 'direct', 'toptal', 'other']
const CURRENCIES = ['USD', 'EUR', 'GBP', 'BDT']
// A brand-new entry landing straight in Rejected covers backfilling history
// you already know the outcome of; Ghosted/Withdrawn stay board/edit-only.
const STAGE_OPTIONS = ['saved', 'applied', 'screening', 'technical', 'final', 'offer', 'rejected']

type FormValues = {
  company: string
  role: string
  jobUrl: string
  source: string
  location: string
  isRemote: boolean
  salaryMinK: string
  salaryMaxK: string
  currency: string
  stage: string
  notes: string
}

const EMPTY_VALUES: FormValues = {
  company: '',
  role: '',
  jobUrl: '',
  source: 'direct',
  location: '',
  isRemote: false,
  salaryMinK: '',
  salaryMaxK: '',
  currency: 'USD',
  stage: 'saved',
  notes: '',
}

export function NewApplicationForm() {
  const [values, setValues] = useState<FormValues>(EMPTY_VALUES)
  const [parseError, setParseError] = useState<string | null>(null)
  const [isParsing, startParsing] = useTransition()
  const [state, formAction] = useActionState<CreateState, FormData>(
    createApplicationAction,
    undefined,
  )

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  function handleParse() {
    const url = values.jobUrl.trim()
    if (!url) return

    setParseError(null)
    startParsing(async () => {
      const result = await parseJobUrlAction(url)
      if (!result.ok) {
        setParseError(result.error)
        return
      }

      const { data } = result
      setValues((prev) => ({
        ...prev,
        company: data.company ?? prev.company,
        role: data.role ?? prev.role,
        location: data.location ?? prev.location,
        isRemote: data.isRemote || prev.isRemote,
        salaryMinK: data.salaryMin ? String(Math.round(data.salaryMin / 1000)) : prev.salaryMinK,
        salaryMaxK: data.salaryMax ? String(Math.round(data.salaryMax / 1000)) : prev.salaryMaxK,
        currency: data.currency ?? prev.currency,
      }))
    })
  }

  return (
    <form action={formAction} className="space-y-6">
      <div className="rounded-xl border border-subtle bg-surface p-4">
        <label htmlFor="jobUrl" className="mb-1.5 block text-sm font-medium">
          Job posting URL
        </label>
        <div className="flex gap-2">
          <input
            id="jobUrl"
            name="jobUrl"
            type="url"
            placeholder="https://company.com/careers/senior-engineer"
            value={values.jobUrl}
            onChange={(event) => {
              update('jobUrl', event.target.value)
              setParseError(null)
            }}
            className="flex-1 rounded-md border border-subtle bg-background px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:focus:border-slate-500 dark:focus:ring-slate-700"
          />
          <button
            type="button"
            onClick={handleParse}
            disabled={isParsing || !values.jobUrl.trim()}
            className="shrink-0 rounded-md border border-subtle px-3 py-2 text-sm font-medium transition hover:bg-background disabled:opacity-50"
          >
            {isParsing ? 'Reading…' : 'Auto-fill'}
          </button>
        </div>
        {parseError && (
          <p className="mt-2 text-sm text-rose-600 dark:text-rose-400">{parseError}</p>
        )}
        <p className="mt-2 text-xs text-muted">
          Pulls company, role, location, and salary where the page has them. Doesn&apos;t work
          everywhere — check the fields below either way.
        </p>
      </div>

      <div className="grid gap-4 rounded-xl border border-subtle bg-surface p-4 sm:grid-cols-2">
        <Field
          label="Company"
          name="company"
          value={values.company}
          onChange={(v) => update('company', v)}
          required
        />
        <Field
          label="Role"
          name="role"
          value={values.role}
          onChange={(v) => update('role', v)}
          required
        />
        <Field
          label="Location"
          name="location"
          value={values.location}
          onChange={(v) => update('location', v)}
        />
        <SelectField
          label="Source"
          name="source"
          value={values.source}
          onChange={(v) => update('source', v)}
          options={SOURCES}
        />
        <SelectField
          label="Stage"
          name="stage"
          value={values.stage}
          onChange={(v) => update('stage', v)}
          options={STAGE_OPTIONS}
          labels={STAGE_LABELS}
        />
        <SelectField
          label="Currency"
          name="currency"
          value={values.currency}
          onChange={(v) => update('currency', v)}
          options={CURRENCIES}
        />

        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="isRemote"
            checked={values.isRemote}
            onChange={(event) => update('isRemote', event.target.checked)}
            className="h-4 w-4 rounded border-subtle"
          />
          Remote
        </label>

        <Field
          label="Salary min (k)"
          name="salaryMin"
          type="number"
          value={values.salaryMinK}
          onChange={(v) => update('salaryMinK', v)}
        />
        <Field
          label="Salary max (k)"
          name="salaryMax"
          type="number"
          value={values.salaryMaxK}
          onChange={(v) => update('salaryMaxK', v)}
        />

        <div className="sm:col-span-2">
          <label htmlFor="notes" className="mb-1.5 block text-sm font-medium">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            value={values.notes}
            onChange={(event) => update('notes', event.target.value)}
            className="w-full rounded-md border border-subtle bg-background px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:focus:border-slate-500 dark:focus:ring-slate-700"
          />
        </div>
      </div>

      {state?.error && <p className="text-sm text-rose-600 dark:text-rose-400">{state.error}</p>}

      <SubmitButton />
    </form>
  )
}

function Field({
  label,
  name,
  value,
  onChange,
  type = 'text',
  required,
}: {
  label: string
  name: string
  value: string
  onChange: (value: string) => void
  type?: string
  required?: boolean
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        className="w-full rounded-md border border-subtle bg-background px-3 py-2 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 dark:focus:border-slate-500 dark:focus:ring-slate-700"
      />
    </div>
  )
}

function SelectField({
  label,
  name,
  value,
  onChange,
  options,
  labels,
}: {
  label: string
  name: string
  value: string
  onChange: (value: string) => void
  options: string[]
  labels?: Record<string, string>
}) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      <select
        id={name}
        name={name}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-md border border-subtle bg-background px-3 py-2 text-sm capitalize outline-none"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {labels?.[option] ?? option}
          </option>
        ))}
      </select>
    </div>
  )
}

function SubmitButton() {
  const { pending } = useFormStatus()

  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-60 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
    >
      {pending ? 'Saving…' : 'Save application'}
    </button>
  )
}
