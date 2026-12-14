# Job Tracker

[![CI](https://github.com/rakibul15/job-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/rakibul15/job-tracker/actions/workflows/ci.yml)

Track job applications through every stage — and find out which channels actually
get replies.

Most trackers tell you where an application *is*. This one records how it *moved*,
which is what makes questions like "where does my funnel break?" and "is LinkedIn
worth the time?" answerable.

**Live demo:** [job-tracker-three-ashen.vercel.app](https://job-tracker-three-ashen.vercel.app)
— the login page pre-fills a demo account, so one click signs you in. Or run
it locally with the seed (below), which loads 90 applications across six
months so nothing is empty on first look.

## Screens

| Route | What's there |
|---|---|
| `/` | Headline stats, applications going stale, upcoming interviews, recent activity |
| `/applications` | Table and kanban board views — search, stage, source filters live in the URL; drag cards between stages |
| `/applications/new` | Add form — paste a job URL and it auto-fills company, role, location, salary |
| `/applications/[id]` | Detail — full stage timeline, contacts, interviews with outcomes, notes, archive |
| `/analytics` | Funnel, reply rate by source, time-in-stage, monthly volume |
| `/admin` | Admin-only. User list, signup dates, per-user application counts, block/delete |

## The design decision that matters

`Application.stage` is a **cached value**. The source of truth is `StageEvent` —
one append-only row per transition, with a timestamp.

That costs a little on writes and buys a lot on reads:

- **Funnel** counts applications that *ever reached* a stage. One rejected after a
  technical round still counts toward "reached technical" — its current stage says
  `rejected`, its history says otherwise.
- **Time-in-stage** pairs each event with the one after it. The gap is the stay.
- **Reply rate** is "ever reached screening", not "is in screening now".

None of that is recoverable from a single mutable `stage` column. Every stage
change goes through `moveStage()` in [`src/lib/applications.ts`](src/lib/applications.ts),
which writes the event and refreshes the cache in one transaction so the two can't
drift.

The aggregations run in SQL ([`src/lib/analytics.ts`](src/lib/analytics.ts)), not by
pulling rows into JS and reducing.

## Stack

| | |
|---|---|
| Framework | Next.js 16 (App Router, Server Actions) |
| Database | Postgres (Neon), same connection in development and production |
| ORM | Prisma 7 with the Neon serverless driver adapter |
| Auth | Signed JWT session in an httpOnly cookie (`jose` + `bcryptjs`) |
| Styling | Tailwind v4 |
| Charts | Hand-rolled CSS/SVG — no chart library |

Chart colors were checked against a colorblind-safety validator: the funnel uses a
single-hue ordinal ramp, and light and dark are separately chosen rather than
flipped, so the lightest step still clears the surface in both modes.

## Running it

```bash
npm install
npm run db:migrate      # applies migrations against DATABASE_URL
npm run db:seed         # 90 demo applications
npm run dev
```

`.env` needs two values:

```
DATABASE_URL="postgresql://user:password@ep-example.region.aws.neon.tech/neondb?sslmode=require"
AUTH_SECRET="<32+ random characters>"
```

`DATABASE_URL` is a Neon connection string — free tier, no card required. Create
a project at [neon.tech](https://neon.tech), grab the connection string it gives
you, and paste it in (a branch of that same project works fine for local dev
too).

Generate a secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### Scripts

| Command | Does |
|---|---|
| `npm run dev` | Dev server |
| `npm run db:migrate` | Apply schema changes |
| `npm run db:seed` | Reset demo data (fixed seed — same output every run) |
| `npm run db:reset` | Drop, re-migrate, re-seed |
| `npm run db:studio` | Prisma Studio |
| `npm test` | Unit tests (Vitest, no database needed) |
| `npm run typecheck` | TypeScript check |

## Tests

`npm test` runs the Vitest suite. Prisma is mocked, so it needs no database and
runs in about a second.

| File | What it pins down |
|---|---|
| `src/lib/applications.test.ts` | `moveStage()` writes the `StageEvent` and the cached `stage` together, refuses to leave a terminal stage, writes nothing on failure, and only touches the caller's own applications |
| `src/lib/analytics.test.ts` | Funnel conversion and reply-rate math, including a step nobody reached (0, not `NaN`) |
| `src/lib/stages.test.ts` | Transition rules: skipping steps is fine, terminal stages are final, `saved` stays out of the funnel |
| `src/lib/job-parser/extract.test.ts` | JSON-LD (incl. `@graph`), bdjobs transfer state, LinkedIn `og:title`, and the single-`<h1>` fallback |
| `src/lib/job-parser/ssrf-guard.test.ts` | Private, loopback, metadata and IPv4-mapped IPv6 addresses are refused; DNS failures fail closed |
| `src/lib/job-parser/normalize-url.test.ts` | LinkedIn feed links map to the public job page; look-alike domains don't |

CI runs lint, type-check and tests on every push and pull request.

## Deploying

Runs on free tiers with no card required: Vercel (hosting), Neon (Postgres),
GitHub Actions (the reminder cron). Point Vercel's `DATABASE_URL` and
`AUTH_SECRET` env vars at the same Neon connection string and secret used
locally, then run `npm run db:migrate` once against that database before
first deploy.

## Job-link parsing

Pasting a posting URL on the add form fetches the page server-side and fills the
form from what it finds ([`src/lib/job-parser/`](src/lib/job-parser)):

1. **JSON-LD `JobPosting`** — the schema.org block most job boards embed for
   Google's job search. Structured fields straight off the page; covers the
   majority of postings with no AI involved.
2. **LinkedIn's `og:title` template** — LinkedIn ships no JSON-LD, but its
   `og:title` is a fixed shape ("{Company} hiring {Role} in {Location} |
   LinkedIn") that's worth matching directly. Feed/collection links
   (`?currentJobId=...`) get rewritten to the public `/jobs/view/{id}` form
   first, since the feed URL sits behind a login wall the public one doesn't.
3. **bdjobs.com's Angular transfer-state** — no JSON-LD either, but the
   Angular app embeds its own API response as JSON (an `<script id="ng-state">`
   tag meant for client hydration) with clean `JobTitle` / `CompnayName` /
   `JobLocation` / `JobSalaryMinSalary` fields. Worth a dedicated pass as the
   dominant Bangladeshi job board.
4. **A page's single `<h1>`** — when the title tag has no separator (so it's
   probably just the site's own branding, like "Acme Careers") and the page
   has exactly one `<h1>`, that heading is a much better signal for the real
   job title. Two or more `<h1>`s is ambiguous, so this step backs off rather
   than guessing.
5. **Open Graph / `<title>`** — the last-resort guess when nothing above
   matched (splits "Senior Engineer at Acme" into role and company).

The fetch is SSRF-guarded: only http(s), hostnames are DNS-resolved and checked
against private ranges (localhost, RFC 1918, cloud metadata at 169.254.169.254),
redirects are followed manually so every hop gets re-checked, and responses are
capped at 2MB with an 8s timeout. Results are cached by URL hash so re-pasting
a link doesn't re-fetch it.

An LLM fallback for pages with no structured data would slot in as a third step
in the same chain — the extraction is behind one function, so adding a provider
doesn't touch the form or the action.

**Known permanent gap: Upwork and Toptal can't be auto-filled.** Both sit behind
Cloudflare's bot-management "challenge" and return 403 to every automated request,
regardless of headers or user agent — confirmed via `cf-mitigated: challenge` on
the response. Job boards want to be crawled (Google indexes their listings);
freelance platforms actively don't want to be scraped, so they block at the edge.
Getting past that means solving a JS challenge or spoofing a browser fingerprint —
bot-detection evasion, not a bug fix — so this is a deliberate non-goal, not a TODO.
The form falls back to manual entry with a clear message rather than a raw status
code.

Verified against real postings across Greenhouse, Ashby, SmartRecruiters, LinkedIn,
bdjobs.com, and a couple of companies' own Next.js career pages — each hits a
different step in the chain above, and none of them return a wrong company or
role (worst case is a blank field for the user to fill in, same principle as
refusing to guess a stale "similar jobs" salary off LinkedIn's sidebar).

## Admin

`User.role` is a plain string (`"user"` default, `"admin"`) — same convention as
`Application.stage`/`source` elsewhere in this schema, checked in TypeScript
rather than a DB enum. The seed creates the demo account and two other regular
accounts so `/admin` has more than one row to show — see
[`prisma/seed.ts`](prisma/seed.ts) for the actual accounts it creates.

The demo account is a regular user, because the login page pre-fills it for
every visitor. The seed creates an admin only when `ADMIN_EMAIL` and
`ADMIN_PASSWORD` are set, so no admin password lives in the repository:

```bash
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run db:seed
```

Scope is deliberately narrow:

- **Read-only overview** — user list, signup dates, per-user application
  counts. Drilling into a user (`/admin/users/[id]`) shows their applications'
  company/role/stage/source only — never their notes, contacts, or interview
  feedback. That boundary is a judgment call, not a technical limit; extending
  it is one more field in a `select`.
- **Block** — `isBlocked` is checked in `getActiveUser()` (`src/lib/auth.ts`),
  which every page and every server action goes through. A block takes effect
  immediately, even against a session that was already logged in, because that
  check re-runs from the database on every request rather than trusting a flag
  baked into the session cookie.
- **Delete** — cascades via `onDelete: Cascade` on every relation back to
  `User`. Confirmed with a native `confirm()` dialog — deliberately not a
  custom modal, since the goal is a hard stop before an irreversible action,
  not a nicer one.

An admin can't block or delete their own account — hidden in the UI and
rejected server-side (`assertNotSelf` in `src/app/(app)/admin/actions.ts`),
since there's no second-admin bootstrap flow to undo it if you locked yourself
out.

## Not built yet

- Follow-up reminder emails on a daily cron
- Resume version tracking, CSV export
