import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  BellRing,
  Check,
  ChevronDown,
  ClipboardList,
  HandHeart,
  Leaf,
  MapPinned,
  MessageSquareWarning,
  Recycle,
  ShieldCheck,
  Sprout,
  Truck,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Reveal } from '../../components/common/Reveal.tsx'
import { LazyEnvironmentVisual } from '../../components/visuals/LazyEnvironmentVisual.tsx'
import { ButtonLink, Card, StatusBadge } from '../../components/ui/index.ts'

const services = [
  {
    number: '01',
    title: 'Public garbage reporting',
    description:
      'A clear future path for residents to identify waste concerns in their neighborhood.',
    icon: ClipboardList,
  },
  {
    number: '02',
    title: 'Waste collection monitoring',
    description:
      'A planned view of collection progress designed to support more coordinated service.',
    icon: MapPinned,
  },
  {
    number: '03',
    title: 'Complaint tracking',
    description:
      'A consistent route for concerns to be reviewed and followed through to resolution.',
    icon: MessageSquareWarning,
  },
  {
    number: '04',
    title: 'Worker management',
    description:
      'A future workspace for assigning collection work and keeping teams informed.',
    icon: UsersRound,
  },
  {
    number: '05',
    title: 'Community participation',
    description:
      'Tools that can help residents and service teams share responsibility for cleaner places.',
    icon: HandHeart,
  },
]

const workflow = [
  {
    title: 'Citizen reports waste',
    description: 'A resident identifies an issue and shares its location.',
    icon: ClipboardList,
  },
  {
    title: 'Administrator verifies',
    description: 'A city administrator reviews and confirms the request.',
    icon: ShieldCheck,
  },
  {
    title: 'Worker gets assigned',
    description: 'A verified task is directed to a collection team.',
    icon: UsersRound,
  },
  {
    title: 'Waste gets collected',
    description: 'The assigned team completes the planned collection.',
    icon: Truck,
  },
  {
    title: 'Complaint gets resolved',
    description: 'The issue is closed after the work is reviewed.',
    icon: BadgeCheck,
  },
]

const impactPrinciples = [
  'Make waste services easier to understand',
  'Support more coordinated collection work',
  'Encourage responsible community participation',
  'Create space for measurable environmental outcomes',
]

const impactPlaceholders = [
  { label: 'Waste diverted', unit: 'kg' },
  { label: 'Reports resolved', unit: 'reports' },
  { label: 'Collection coverage', unit: 'areas' },
  { label: 'Community participation', unit: '%' },
]

const questions = [
  {
    question: 'What is the Public Waste Management System?',
    answer:
      'It is a project foundation for bringing public waste reporting, collection workflows, and community participation into a clear digital experience.',
  },
  {
    question: 'Can I submit a waste report from this website?',
    answer:
      'Not yet. The Report Waste route is an honest placeholder. Reports are not submitted, stored, or sent to a service team in this preview.',
  },
  {
    question: 'Are the impact statistics real?',
    answer:
      'No. The impact figures are labelled demo placeholders and intentionally show no values. Real metrics require verified service data.',
  },
  {
    question: 'How will reports be handled in the planned workflow?',
    answer:
      'The proposed flow is: a citizen reports waste, an administrator verifies it, a worker is assigned, collection takes place, and the complaint is resolved. This workflow is descriptive only and is not active.',
  },
  {
    question: 'How can I contact the local service team?',
    answer:
      'A participating service owner and official contact details have not been configured yet. Please use your local authority’s existing channels for current waste-service requests.',
  },
]

export function HomePage() {
  return (
    <main>
      <section
        aria-labelledby="hero-title"
        className="border-line relative isolate grid min-h-[min(48rem,calc(100svh-4.75rem))] grid-cols-1 items-center overflow-hidden border-b px-4 py-14 sm:px-7 lg:min-h-[42rem] lg:grid-cols-[1.05fr_0.95fr] lg:px-10 lg:py-16"
        id="home"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_76%_44%,rgba(19,104,61,0.2),transparent_44%),linear-gradient(180deg,rgba(8,19,12,0.2),transparent_80%)]"
        />
        <div
          aria-hidden="true"
          className="border-neon/[0.07] pointer-events-none absolute top-12 right-[-7rem] -z-10 size-72 rounded-full border sm:top-8 sm:right-[-5rem] sm:size-96 lg:top-[12%] lg:right-[6%] lg:size-[34rem]"
        />

        <div className="relative z-10 mx-auto w-full max-w-[1440px] lg:col-span-2 lg:grid lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div className="relative z-10 max-w-3xl">
            <Reveal>
              <StatusBadge dot tone="success">
                A cleaner future starts together
              </StatusBadge>
            </Reveal>
            <Reveal delay={0.06}>
              <h1
                className="font-display mt-7 max-w-3xl text-[clamp(3.1rem,9vw,6.6rem)] leading-[0.91] font-semibold tracking-[-0.075em] text-white"
                id="hero-title"
              >
                BUILD A CLEANER <span className="text-gradient">TOMORROW.</span>
              </h1>
              <p className="text-mist mt-6 max-w-xl text-sm leading-7 sm:text-base sm:leading-8">
                Smart public waste management for cleaner communities, responsible
                citizens and sustainable cities.
              </p>
            </Reveal>
            <Reveal delay={0.12}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <ButtonLink
                  size="lg"
                  to="/report"
                  trailingIcon={<ArrowRight aria-hidden="true" size={16} />}
                >
                  Report Waste
                </ButtonLink>
                <a
                  className="border-line-bright text-mist hover:border-neon/35 inline-flex min-h-13 items-center gap-2 rounded-xl border px-5 text-sm font-semibold transition hover:text-white"
                  href="#services"
                >
                  Explore Platform
                  <ArrowDown aria-hidden="true" size={15} />
                </a>
              </div>
              <p className="text-muted mt-5 max-w-lg text-xs leading-5">
                Public preview only. Reporting, accounts, and city services are not active
                yet.
              </p>
            </Reveal>
          </div>

          <div className="pointer-events-none absolute top-24 -right-32 w-[min(86vw,30rem)] opacity-25 sm:top-10 sm:-right-20 sm:opacity-40 lg:relative lg:top-auto lg:right-auto lg:ml-auto lg:w-full lg:max-w-[38rem] lg:opacity-100">
            <LazyEnvironmentVisual />
          </div>

          <div className="text-muted absolute right-5 bottom-5 hidden items-center gap-2 text-[0.62rem] tracking-[0.18em] uppercase lg:flex">
            <span className="bg-neon status-pulse size-1.5 rounded-full" />
            Designed for a lighter footprint
          </div>
        </div>
      </section>

      <div className="border-line bg-abyss/70 border-b">
        <div className="text-muted mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 py-5 text-[0.65rem] font-medium tracking-[0.15em] uppercase sm:px-7 lg:px-10">
          <span className="inline-flex items-center gap-2">
            <Sprout aria-hidden="true" className="text-neon" size={15} />
            People first
          </span>
          <span className="bg-line-bright hidden h-4 w-px sm:block" />
          <span>Cleaner communities</span>
          <span className="bg-line-bright hidden h-4 w-px sm:block" />
          <span>Smarter city systems</span>
          <span className="bg-line-bright hidden h-4 w-px sm:block" />
          <span>Responsible by design</span>
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] space-y-20 px-4 py-16 sm:space-y-28 sm:px-7 sm:py-20 lg:space-y-36 lg:px-10 lg:py-28">
        <Reveal>
          <section aria-labelledby="about-title" className="scroll-mt-28" id="about">
            <SectionHeading
              eyebrow="About the project"
              id="about-title"
              title="Good public services start with shared responsibility."
              description="Our purpose is to create a clear, people-centered digital foundation for handling waste concerns and supporting healthier, more sustainable neighborhoods."
            />
            <div className="mt-8 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
              <Card className="relative min-h-72 overflow-hidden p-6 sm:p-8">
                <div
                  aria-hidden="true"
                  className="bg-emerald/10 absolute -right-20 -bottom-28 size-72 rounded-full blur-3xl"
                />
                <div className="relative">
                  <div className="border-neon/20 bg-neon/[0.07] text-neon flex size-11 items-center justify-center rounded-xl border">
                    <Recycle aria-hidden="true" size={21} />
                  </div>
                  <p className="eyebrow mt-6">The vision</p>
                  <h3 className="font-display mt-3 max-w-xl text-2xl font-semibold tracking-[-0.04em] text-white sm:text-3xl">
                    One considered system. A more thoughtful way to care for our shared
                    spaces.
                  </h3>
                  <p className="text-mist mt-4 max-w-xl text-sm leading-7">
                    The project aims to make public waste services easier to navigate,
                    give service teams a clearer workflow, and help communities take part
                    in building cleaner places.
                  </p>
                </div>
              </Card>
              <Card className="p-6 sm:p-8">
                <p className="eyebrow">Project objectives</p>
                <ul className="mt-6 grid gap-5">
                  {[
                    'Make waste concerns easier to identify and report.',
                    'Give administrators a clear review and assignment path.',
                    'Support field teams with coordinated work information.',
                    'Create a foundation for measuring verified environmental impact.',
                  ].map((objective) => (
                    <li className="flex items-start gap-3" key={objective}>
                      <span className="bg-neon/10 text-neon mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full">
                        <Check aria-hidden="true" size={12} strokeWidth={2.5} />
                      </span>
                      <span className="text-mist text-sm leading-6">{objective}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section
            aria-labelledby="services-title"
            className="scroll-mt-28"
            id="services"
          >
            <SectionHeading
              eyebrow="A connected service model"
              id="services-title"
              title="The right tools for cleaner public spaces."
              description="A planned set of capabilities for residents, administrators, and collection teams. These service concepts are not active in this preview."
            />
            <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {services.map(({ number, title, description, icon: Icon }, index) => (
                <Reveal delay={index * 0.045} key={number}>
                  <Card className="group h-full min-h-56 p-5 sm:p-6" interactive>
                    <div className="flex items-start justify-between">
                      <span className="border-line bg-panel-raised text-neon group-hover:border-neon/25 group-hover:bg-neon/[0.06] flex size-11 items-center justify-center rounded-xl border transition">
                        <Icon aria-hidden="true" size={20} strokeWidth={1.7} />
                      </span>
                      <span className="font-display text-muted text-xs tracking-[0.15em]">
                        {number}
                      </span>
                    </div>
                    <h3 className="font-display mt-6 text-lg font-semibold text-white">
                      {title}
                    </h3>
                    <p className="text-mist mt-2 text-sm leading-6">{description}</p>
                  </Card>
                </Reveal>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section
            aria-labelledby="workflow-title"
            className="scroll-mt-28"
            id="how-it-works"
          >
            <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
              <SectionHeading
                eyebrow="Planned workflow"
                id="workflow-title"
                title="A clear path from report to resolution."
                description="The proposed service journey keeps each handoff visible. This describes the future workflow; no tasks are created or assigned here."
              />
              <StatusBadge className="mb-1 self-start sm:self-auto" dot tone="warning">
                Future workflow
              </StatusBadge>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {workflow.map(({ title, description, icon: Icon }, index) => (
                <Card className="relative min-h-56 p-5" key={title}>
                  {index < workflow.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="bg-neon/30 absolute top-10 right-[-0.75rem] z-10 hidden h-px w-3 lg:block"
                    />
                  )}
                  <span className="font-display text-neon text-xs tracking-[0.15em]">
                    STEP 0{index + 1}
                  </span>
                  <span className="bg-panel-raised text-mist mt-5 flex size-10 items-center justify-center rounded-xl">
                    <Icon aria-hidden="true" size={18} strokeWidth={1.7} />
                  </span>
                  <h3 className="font-display mt-5 text-base leading-6 font-semibold text-white">
                    {title}
                  </h3>
                  <p className="text-muted mt-2 text-xs leading-5">{description}</p>
                </Card>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section aria-labelledby="impact-title" className="scroll-mt-28" id="impact">
            <div className="border-emerald/30 relative overflow-hidden rounded-[1.75rem] border bg-[linear-gradient(135deg,#0b291a,#09120d_65%,#0d1911)] px-6 py-9 sm:px-9 sm:py-12 lg:px-12">
              <div
                aria-hidden="true"
                className="border-neon/[0.08] pointer-events-none absolute -top-32 -right-28 size-96 rounded-full border"
              />
              <div className="relative grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:items-end">
                <div>
                  <p className="eyebrow">Environmental impact</p>
                  <h2
                    className="font-display mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.05em] text-white sm:text-4xl"
                    id="impact-title"
                  >
                    Better systems can help make better outcomes possible.
                  </h2>
                  <p className="text-mist mt-4 max-w-2xl text-sm leading-7">
                    The long-term goal is to support cleaner public spaces, coordinated
                    collection, and decisions informed by verified service data—not
                    invented estimates.
                  </p>
                </div>
                <ul className="grid gap-3">
                  {impactPrinciples.map((principle) => (
                    <li
                      className="text-mist flex items-start gap-3 text-sm"
                      key={principle}
                    >
                      <Leaf
                        aria-hidden="true"
                        className="text-neon mt-0.5 shrink-0"
                        size={15}
                      />
                      {principle}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="eyebrow">Impact dashboard preview</p>
                <h3 className="font-display mt-2 text-xl font-semibold text-white">
                  The metrics will follow the evidence.
                </h3>
              </div>
              <StatusBadge tone="info">Demo placeholders · not live data</StatusBadge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
              {impactPlaceholders.map(({ label, unit }) => (
                <Card className="p-4 sm:p-5" key={label}>
                  <p className="text-muted text-xs leading-5">{label}</p>
                  <p className="font-display mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                    <span aria-hidden="true" className="text-neon">
                      --
                    </span>
                    <span className="sr-only">Demo placeholder, no value available</span>
                  </p>
                  <p className="text-muted mt-1 text-xs">
                    {unit} · awaiting verified data
                  </p>
                </Card>
              ))}
            </div>
            <p className="text-muted mt-3 text-xs leading-5">
              All statistics are demo placeholders. Values will remain blank until
              verified data is connected.
            </p>
          </section>
        </Reveal>

        <Reveal>
          <section aria-labelledby="contact-title" className="scroll-mt-28" id="contact">
            <div className="grid gap-5 lg:grid-cols-[1fr_0.8fr] lg:items-center">
              <div>
                <p className="eyebrow">Stay connected</p>
                <h2
                  className="font-display mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.05em] text-white sm:text-4xl"
                  id="contact-title"
                >
                  Cleaner neighborhoods are a shared effort.
                </h2>
                <p className="text-mist mt-4 max-w-xl text-sm leading-7">
                  Official contact details will be added when a participating municipal
                  service is identified. No message is collected or sent from this
                  preview.
                </p>
              </div>
              <Card className="p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <span className="border-neon/20 bg-neon/[0.07] text-neon flex size-10 shrink-0 items-center justify-center rounded-xl border">
                    <BellRing aria-hidden="true" size={18} />
                  </span>
                  <div>
                    <h3 className="font-semibold text-white">
                      Looking for a local service?
                    </h3>
                    <p className="text-mist mt-2 text-sm leading-6">
                      For active waste collection requests, please contact your local
                      authority through its existing official channels.
                    </p>
                    <Link
                      className="text-neon mt-4 inline-flex items-center gap-2 text-sm font-semibold transition hover:text-[#d6ff82]"
                      to="/citizen"
                    >
                      Explore the citizen route
                      <ArrowUpRight aria-hidden="true" size={15} />
                    </Link>
                  </div>
                </div>
              </Card>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section aria-labelledby="faq-title" className="scroll-mt-28" id="faq">
            <SectionHeading
              eyebrow="Frequently asked questions"
              id="faq-title"
              title="A few things worth knowing."
              description="A clear preview of what is planned—and what is not live yet."
            />
            <div className="divide-line border-line mt-6 divide-y border-y">
              {questions.map(({ question, answer }) => (
                <details className="group py-5" key={question}>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-white marker:hidden">
                    {question}
                    <ChevronDown
                      aria-hidden="true"
                      className="text-muted shrink-0 transition group-open:rotate-180"
                      size={18}
                    />
                  </summary>
                  <p className="text-mist max-w-3xl pt-4 text-sm leading-7">{answer}</p>
                </details>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="border-line bg-panel relative overflow-hidden rounded-[1.5rem] border px-6 py-8 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:px-9">
            <div
              aria-hidden="true"
              className="bg-emerald/10 pointer-events-none absolute -right-10 -bottom-24 size-56 rounded-full blur-3xl"
            />
            <div className="relative">
              <p className="eyebrow">The platform foundation</p>
              <h2 className="font-display mt-2 text-xl font-semibold text-white">
                Built for the city we want to live in.
              </h2>
            </div>
            <ButtonLink
              className="relative mt-5 sm:mt-0"
              to="/system"
              trailingIcon={<ArrowRight aria-hidden="true" size={15} />}
              variant="secondary"
            >
              Explore platform
            </ButtonLink>
          </section>
        </Reveal>
      </div>
    </main>
  )
}

interface SectionHeadingProps {
  eyebrow: string
  title: string
  description: string
  id: string
}

function SectionHeading({ eyebrow, title, description, id }: SectionHeadingProps) {
  return (
    <div className="max-w-3xl">
      <p className="eyebrow">{eyebrow}</p>
      <h2
        className="font-display mt-3 text-2xl font-semibold tracking-[-0.045em] text-white sm:text-3xl lg:text-4xl"
        id={id}
      >
        {title}
      </h2>
      <p className="text-mist mt-3 max-w-2xl text-sm leading-7 sm:text-base">
        {description}
      </p>
    </div>
  )
}
