export type ParsedJob = {
  company: string | null
  role: string | null
  location: string | null
  isRemote: boolean
  salaryMin: number | null
  salaryMax: number | null
  currency: string | null
}

export const EMPTY_PARSED_JOB: ParsedJob = {
  company: null,
  role: null,
  location: null,
  isRemote: false,
  salaryMin: null,
  salaryMax: null,
  currency: null,
}
