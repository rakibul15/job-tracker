import 'dotenv/config'
import { PrismaNeon } from '@prisma/adapter-neon'
import { PrismaClient } from '../src/generated/prisma/client'
import { hash } from 'bcryptjs'

const prisma = new PrismaClient({
  adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL! }),
})

// Fixed seed so `db:reset` produces the same demo data every time — makes
// screenshots and the deployed demo stable.
let seed = 20260805
function rand() {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)]
const between = (min: number, max: number) =>
  Math.floor(rand() * (max - min + 1)) + min

const DAY = 24 * 60 * 60 * 1000
const NOW = new Date()
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY)

const COMPANIES = [
  'Vercel', 'Linear', 'Supabase', 'Railway', 'Neon', 'PlanetScale', 'Resend',
  'Clerk', 'Sentry', 'Datadog', 'Stripe', 'Shopify', 'Figma', 'Notion',
  'Airtable', 'Retool', 'Postman', 'Hasura', 'Prisma', 'Remote', 'Deel',
  'Toptal', 'Turing', 'Andela', 'Gitlab', 'Automattic', 'Zapier', 'Buffer',
  'Doist', 'Hotjar', 'Ghost', 'Cal.com', 'Documenso', 'Trigger.dev',
  'Upstash', 'Turso', 'Xata', 'Convex', 'Liveblocks', 'Novu',
  'Algolia', 'Contentful', 'Sanity', 'Strapi', 'Payload', 'Directus',
  'Grafana', 'Netlify', 'Cloudflare', 'Fly.io', 'Render', 'Fathom',
  'Plausible', 'Baremetrics', 'Chatwoot', 'Formbricks', 'Twenty', 'Dub',
  'Inngest', 'Knock', 'Courier', 'Unkey', 'Infisical', 'Openstatus',
]

const ROLES = [
  'Frontend Engineer', 'Senior Frontend Engineer', 'Full Stack Engineer',
  'Senior Full Stack Engineer', 'React Engineer', 'Product Engineer',
  'Software Engineer', 'Senior Software Engineer', 'Web Engineer',
  'Frontend Developer (Contract)',
]

const LOCATIONS = [
  'Remote', 'Remote (EU)', 'Remote (US)', 'Remote (Global)',
  'London, UK', 'Berlin, Germany', 'Singapore', 'Dubai, UAE',
]

// Each source has its own reply rate — this is what makes the analytics page
// say something interesting rather than showing five identical bars.
const SOURCES = [
  { name: 'linkedin', weight: 40, replyRate: 0.16 },
  { name: 'upwork', weight: 18, replyRate: 0.4 },
  { name: 'direct', weight: 14, replyRate: 0.28 },
  { name: 'referral', weight: 16, replyRate: 0.8 },
  { name: 'toptal', weight: 7, replyRate: 0.35 },
  { name: 'other', weight: 5, replyRate: 0.22 },
] as const

function pickSource() {
  const total = SOURCES.reduce((sum, s) => sum + s.weight, 0)
  let roll = rand() * total
  for (const source of SOURCES) {
    roll -= source.weight
    if (roll <= 0) return source
  }
  return SOURCES[0]
}

const FIRST_NAMES = ['Sarah', 'Michael', 'Priya', 'David', 'Elena', 'James', 'Aisha', 'Tom', 'Nadia', 'Lucas']
const LAST_NAMES = ['Chen', 'Okafor', 'Sharma', 'Miller', 'Rossi', 'Baker', 'Rahman', 'Novak', 'Haddad', 'Silva']
const fullName = () => `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`

type Transition = { stage: string; at: Date }

/**
 * Walks one application forward through the funnel until it either closes or
 * runs past today. Returns the transitions so the caller can write real
 * StageEvent rows — the analytics all derive from these.
 */
function simulate(replyRate: number): Transition[] {
  // Weighted toward the recent past: a real job hunt has more applications
  // still in flight than finished ones, and the board should reflect that.
  const appliedAt = rand() < 0.55 ? daysAgo(between(2, 45)) : daysAgo(between(46, 175))
  const path: Transition[] = [{ stage: 'applied', at: appliedAt }]
  let cursor = appliedAt

  const step = (min: number, max: number) => {
    cursor = new Date(cursor.getTime() + between(min, max) * DAY)
    return cursor <= NOW
  }

  if (rand() > replyRate) {
    // No reply. Only auto-ghost once enough time has passed — and not always,
    // since in practice some stale ones never get marked.
    const staleFor = NOW.getTime() - appliedAt.getTime()
    if (staleFor > 25 * DAY && rand() < 0.75) {
      path.push({ stage: 'ghosted', at: new Date(appliedAt.getTime() + 21 * DAY) })
    }
    return path
  }

  if (!step(2, 14)) return path
  path.push({ stage: 'screening', at: cursor })

  if (rand() > 0.62) {
    if (step(1, 8)) path.push({ stage: 'rejected', at: cursor })
    return path
  }
  if (!step(4, 12)) return path
  path.push({ stage: 'technical', at: cursor })

  if (rand() > 0.5) {
    if (step(2, 10)) path.push({ stage: 'rejected', at: cursor })
    return path
  }
  if (!step(5, 14)) return path
  path.push({ stage: 'final', at: cursor })

  if (rand() > 0.38) {
    if (step(3, 12)) path.push({ stage: 'rejected', at: cursor })
    return path
  }
  if (!step(4, 15)) return path
  path.push({ stage: 'offer', at: cursor })

  return path
}

// Two lightweight accounts alongside the main demo user, purely so the admin
// panel has more than one row to show — a handful of applications each, not
// the full 90-application simulation.
const OTHER_DEMO_USERS = [
  { email: 'sarah@jobtracker.dev', name: 'Sarah Chen' },
  { email: 'omar@jobtracker.dev', name: 'Omar Rahman' },
] as const

async function main() {
  console.log('Resetting demo data…')
  await prisma.user.deleteMany({
    where: { email: { in: ['demo@jobtracker.dev', ...OTHER_DEMO_USERS.map((u) => u.email)] } },
  })

  // The login page pre-fills this account for anyone who visits the live demo,
  // so it must stay a regular user: an admin can see, block and delete every
  // other account. The admin account comes from seedAdmin() below instead.
  const user = await prisma.user.create({
    data: {
      email: 'demo@jobtracker.dev',
      name: 'Demo User',
      role: 'user',
      passwordHash: await hash('demo1234', 12),
    },
  })

  const tagNames = [
    ['remote-first', '#0ea5e9'],
    ['dream-company', '#f59e0b'],
    ['startup', '#8b5cf6'],
    ['contract', '#10b981'],
    ['needs-followup', '#ef4444'],
  ] as const

  const tags = await Promise.all(
    tagNames.map(([name, color]) =>
      prisma.tag.create({ data: { userId: user.id, name, color } }),
    ),
  )

  const usedCompanies = new Set<string>()
  let created = 0

  // A handful of bookmarked-but-not-applied roles, so the first board column
  // isn't empty.
  for (let i = 0; i < 6; i++) {
    let company = pick(COMPANIES)
    while (usedCompanies.has(company)) company = pick(COMPANIES)
    usedCompanies.add(company)

    const savedAt = daysAgo(between(1, 20))
    await prisma.application.create({
      data: {
        userId: user.id,
        company,
        role: pick(ROLES),
        jobUrl: `https://jobs.example.com/${company.toLowerCase()}/${between(1000, 9999)}`,
        source: pickSource().name,
        location: pick(LOCATIONS),
        isRemote: rand() < 0.8,
        salaryMin: between(6, 11) * 10000,
        salaryMax: between(12, 18) * 10000,
        stage: 'saved',
        appliedAt: null,
        createdAt: savedAt,
        lastActivityAt: savedAt,
        stageEvents: { create: { fromStage: null, toStage: 'saved', occurredAt: savedAt } },
      },
    })
    created++
  }

  for (let i = 0; i < 84; i++) {
    let company = pick(COMPANIES)
    let guard = 0
    while (usedCompanies.has(company) && guard++ < 50) company = pick(COMPANIES)
    usedCompanies.add(company)

    const source = pickSource()
    const path = simulate(source.replyRate)
    const finalStage = path[path.length - 1]
    const appliedAt = path[0].at

    const application = await prisma.application.create({
      data: {
        userId: user.id,
        company,
        role: pick(ROLES),
        jobUrl: `https://jobs.example.com/${company.toLowerCase()}/${between(1000, 9999)}`,
        source: source.name,
        location: pick(LOCATIONS),
        isRemote: rand() < 0.75,
        salaryMin: between(6, 11) * 10000,
        salaryMax: between(12, 18) * 10000,
        stage: finalStage.stage,
        appliedAt,
        createdAt: appliedAt,
        lastActivityAt: finalStage.at,
        notes: rand() < 0.3 ? 'Found via the weekly remote-jobs newsletter.' : null,
        stageEvents: {
          create: path.map((transition, index) => ({
            fromStage: index === 0 ? null : path[index - 1].stage,
            toStage: transition.stage,
            occurredAt: transition.at,
          })),
        },
      },
    })
    created++

    // Referrals came from a person — record who.
    if (source.name === 'referral' || rand() < 0.25) {
      await prisma.contact.create({
        data: {
          applicationId: application.id,
          name: fullName(),
          role: pick(['Recruiter', 'Engineering Manager', 'Referrer', 'Talent Partner']),
          email: `contact${between(10, 99)}@${company.toLowerCase()}.com`,
          createdAt: appliedAt,
        },
      })
    }

    // Anything that reached a technical round had at least one interview.
    const reachedTechnical = path.some((t) => t.stage === 'technical')
    if (reachedTechnical) {
      const technicalAt = path.find((t) => t.stage === 'technical')!.at
      await prisma.interview.create({
        data: {
          applicationId: application.id,
          type: 'technical',
          scheduledAt: technicalAt,
          durationMin: pick([45, 60, 90]),
          interviewer: fullName(),
          prepNotes: 'Review the take-home brief and the system design notes.',
          outcome: path.some((t) => t.stage === 'final' || t.stage === 'offer')
            ? 'passed'
            : 'failed',
          createdAt: technicalAt,
        },
      })
    }

    for (const tag of tags) {
      if (rand() < 0.18) {
        await prisma.applicationTag.create({
          data: { applicationId: application.id, tagId: tag.id },
        })
      }
    }
  }

  // The simulation rarely leaves an application parked mid-funnel — most have
  // resolved by "today". Walk a few recent ones partway forward so the board's
  // middle columns aren't empty on first load.
  // Deepest targets first — they need the most runway between "applied" and
  // today, so they're paired with the oldest candidates.
  const inFlightTargets = [
    'final', 'final',
    'technical', 'technical', 'technical',
    'screening', 'screening', 'screening', 'screening',
  ]

  const candidates = await prisma.application.findMany({
    where: {
      userId: user.id,
      stage: 'applied',
      // Recent enough that "still in screening" is believable — an application
      // parked mid-funnel for five months would just read as a data bug.
      appliedAt: { lt: daysAgo(16), gt: daysAgo(70) },
    },
    orderBy: { appliedAt: 'asc' },
    take: inFlightTargets.length,
    select: { id: true, appliedAt: true },
  })

  for (const [index, application] of candidates.entries()) {
    const target = inFlightTargets[index]
    const ladder = ['screening', 'technical', 'final']
    const upTo = ladder.indexOf(target)

    let cursor = application.appliedAt ?? daysAgo(30)
    let previous = 'applied'

    for (let step = 0; step <= upTo; step++) {
      const next = new Date(cursor.getTime() + between(2, 6) * DAY)
      if (next > NOW) break

      await prisma.stageEvent.create({
        data: {
          applicationId: application.id,
          fromStage: previous,
          toStage: ladder[step],
          occurredAt: next,
        },
      })
      previous = ladder[step]
      cursor = next
    }

    if (previous !== 'applied') {
      await prisma.application.update({
        where: { id: application.id },
        data: { stage: previous, lastActivityAt: cursor },
      })
    }
  }

  // A couple of interviews in the near future, so the dashboard has something
  // to show under "upcoming".
  const live = await prisma.application.findMany({
    where: { userId: user.id, stage: { in: ['screening', 'technical', 'final'] } },
    take: 3,
  })
  for (const application of live) {
    await prisma.interview.create({
      data: {
        applicationId: application.id,
        type: pick(['screening', 'technical', 'system_design', 'final']),
        scheduledAt: new Date(NOW.getTime() + between(1, 9) * DAY),
        durationMin: pick([30, 45, 60]),
        interviewer: fullName(),
        prepNotes: 'Prepare two project walkthroughs and questions about the team.',
        outcome: 'pending',
      },
    })
  }

  // A couple of other accounts, each with a handful of applications — just
  // enough for the admin panel to show something besides yourself.
  for (const other of OTHER_DEMO_USERS) {
    const otherUser = await prisma.user.create({
      data: {
        email: other.email,
        name: other.name,
        passwordHash: await hash('demo1234', 12),
        createdAt: daysAgo(between(5, 60)),
      },
    })

    const count = between(4, 9)
    for (let i = 0; i < count; i++) {
      const company = pick(COMPANIES)
      const source = pickSource()
      const path = simulate(source.replyRate)
      const finalStage = path[path.length - 1]
      const appliedAt = path[0].at

      await prisma.application.create({
        data: {
          userId: otherUser.id,
          company,
          role: pick(ROLES),
          source: source.name,
          location: pick(LOCATIONS),
          isRemote: rand() < 0.75,
          stage: finalStage.stage,
          appliedAt,
          createdAt: appliedAt,
          lastActivityAt: finalStage.at,
          stageEvents: {
            create: path.map((transition, index) => ({
              fromStage: index === 0 ? null : path[index - 1].stage,
              toStage: transition.stage,
              occurredAt: transition.at,
            })),
          },
        },
      })
    }
  }

  await seedAdmin()

  const events = await prisma.stageEvent.count()
  const totalUsers = await prisma.user.count()
  const admins = await prisma.user.count({ where: { role: 'admin' } })
  console.log(`Seeded ${created} applications and ${events} stage events.`)
  console.log(`${totalUsers} users total, ${admins} of them admin.`)
  console.log('Login with  demo@jobtracker.dev  /  demo1234  (regular user)')
}

/**
 * Creates the admin account from ADMIN_EMAIL and ADMIN_PASSWORD, so no admin
 * password lives in the repository. Without both variables, no admin is made.
 * An existing account with that email is promoted and keeps its password.
 */
async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password) {
    console.log('ADMIN_EMAIL and ADMIN_PASSWORD are not both set: no admin account created.')
    return
  }
  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters.')
  }

  await prisma.user.upsert({
    where: { email },
    update: { role: 'admin' },
    create: { email, name: 'Admin', role: 'admin', passwordHash: await hash(password, 12) },
  })
  console.log(`Admin account: ${email}`)
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
