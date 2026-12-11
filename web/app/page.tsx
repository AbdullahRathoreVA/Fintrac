import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Ban,
  BrainCircuit,
  ClipboardCheck,
  Database,
  FlaskConical,
  Gauge,
  GraduationCap,
  Link2,
  ListChecks,
  ScanSearch,
  Scale,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  Workflow,
} from "lucide-react";
import { SiteNav } from "@/components/landing/SiteNav";
import { HeroScene } from "@/components/landing/HeroScene";
import { Reveal } from "@/components/landing/Reveal";
import { LinkChecker } from "@/components/links/LinkChecker";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { SITE_DESCRIPTION } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "FinTrac — Explainable fraud-risk detection and investigation" },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

const STEPS = [
  {
    icon: Gauge,
    title: "Score",
    body: "Each transaction receives a calibrated risk score from a gradient-boosted model, cross-checked against an anomaly detector and a simpler logistic-regression baseline.",
  },
  {
    icon: BrainCircuit,
    title: "Explain",
    body: "Every alert lists the factors that pushed its score up or down — a new device, an unusual hour, rapid transfers — next to what is typical for that customer.",
  },
  {
    icon: Search,
    title: "Investigate",
    body: "Analysts see the customer's recent activity, the devices and payees involved, and any other alerts that share them, all on one screen.",
  },
  {
    icon: UserCheck,
    title: "Decide",
    body: "A person clears or refers the case and writes down why. Every status change, assignment and note is kept in an audit trail.",
  },
];

const FEATURES = [
  {
    icon: BrainCircuit,
    title: "Explainable alerts",
    body: "Exact per-transaction attributions show which signals raised or lowered the score, with the customer's typical value for comparison.",
  },
  {
    icon: Workflow,
    title: "Investigation workflow",
    body: "New → In review → Escalated → Cleared or Referred, with assignment, case notes and supervisor-only reopening.",
  },
  {
    icon: FlaskConical,
    title: "Scenario lab",
    body: "Replay account takeover, card testing, mule transfers and social engineering as clearly labelled controlled tests and watch the score react.",
  },
  {
    icon: Link2,
    title: "Scam link & SMS checker",
    body: "Spots look-alike bank and wallet domains, prize and BISP-style lures, and requests for OTPs or CNIC — in English and Roman Urdu.",
  },
  {
    icon: Scale,
    title: "Honest evaluation",
    body: "Time-ordered train/test split, a leakage study, calibration checks and comparison against baseline and unsupervised models.",
  },
  {
    icon: ListChecks,
    title: "Workload-aware alerting",
    body: "Thresholds are set from analyst capacity, so the team sees how many alerts a day each setting creates — and what it misses.",
  },
];

const PRINCIPLES = [
  {
    icon: UserCheck,
    title: "A person makes every decision",
    body: "FinTrac raises alerts for review. Only an analyst can clear or refer a case, and closing one requires a written reason.",
  },
  {
    icon: Ban,
    title: "No automatic blocking",
    body: "The system never blocks, freezes or declines a transaction, and never labels a customer. It is decision support, nothing more.",
  },
  {
    icon: ClipboardCheck,
    title: "Explanations are associations, not proof",
    body: "Factors describe what moved the model's score. They are statistical patterns in the data — not evidence that anyone did something wrong.",
  },
  {
    icon: Database,
    title: "Synthetic data, real privacy",
    body: "The models are trained and demonstrated on a synthetic transaction dataset. No real customer, account or card data is used.",
  },
];

const TEAM = [
  { name: "Muhammad Bilal Atique", role: "Team Lead" },
  { name: "Muhammad Wasay Noman", role: "Team member" },
  { name: "Muhammad Waqar Ali Rathore", role: "Team member" },
  { name: "Muhammad Nehal", role: "Team member" },
];

function SectionHeading({ eyebrow, title, body, id }: { eyebrow: string; title: string; body?: string; id: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="eyebrow text-cyan-300/90">{eyebrow}</p>
      <h2 id={id} className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        {title}
      </h2>
      {body && <p className="mt-4 text-base leading-relaxed text-slate-400">{body}</p>}
    </div>
  );
}

export default function LandingPage() {
  return (
    <>
      <SiteNav />
      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden" aria-labelledby="hero-title">
          <div className="mx-auto grid max-w-7xl items-center gap-6 px-5 pb-16 pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-4 lg:pb-24 lg:pt-14">
            <div className="relative z-10 order-2 lg:order-1">
              <Reveal>
                <p className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/[0.06] px-3 py-1 text-xs font-medium text-cyan-100">
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden />
                  Final Year Project · University of Karachi
                </p>
              </Reveal>
              <Reveal delay={0.05}>
                <h1 id="hero-title" className="mt-6 text-4xl font-semibold leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.6rem]">
                  Spot suspicious transactions.{" "}
                  <span className="text-gradient">Explain every alert.</span> Let people decide.
                </h1>
              </Reveal>
              <Reveal delay={0.1}>
                <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                  FinTrac is an explainable fraud-risk system for digital payments. It scores each transaction, shows the
                  factors that raised or lowered its risk, and gives analysts a clear workflow to investigate — it never
                  blocks a payment or accuses anyone on its own.
                </p>
              </Reveal>
              <Reveal delay={0.15}>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <ButtonLink href="/login" variant="primary" size="lg">
                    Open analyst console <ArrowRight className="h-4 w-4" aria-hidden />
                  </ButtonLink>
                  <ButtonLink href="#check" variant="secondary" size="lg">
                    <ScanSearch className="h-4 w-4" aria-hidden /> Check a suspicious link
                  </ButtonLink>
                </div>
              </Reveal>
              <Reveal delay={0.2}>
                <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-400">
                  {["Calibrated risk scores", "Plain-language explanations", "Human-led decisions", "Full audit trail"].map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <BadgeCheck className="h-4 w-4 text-emerald-300" aria-hidden />
                      {t}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
            <div className="relative order-1 h-[320px] sm:h-[420px] lg:order-2 lg:h-[560px]">
              <HeroScene />
              <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-4 rounded-full border border-white/10 bg-ink-950/60 px-4 py-1.5 text-[0.7rem] text-slate-300 backdrop-blur lg:bottom-8">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-cyan-300" aria-hidden /> Scored transaction
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-400" aria-hidden /> Flagged for review
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Checker */}
        <section id="check" className="scroll-mt-20 px-5 py-20 sm:px-8" aria-labelledby="check-title">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <SectionHeading
                id="check-title"
                eyebrow="Free · no sign-in"
                title="Got a suspicious SMS or link?"
                body="Paste it below. FinTrac looks for look-alike bank and wallet domains, prize and BISP-style lures, and requests for your OTP, PIN or CNIC."
              />
            </Reveal>
            <Reveal delay={0.05}>
              <div className="glass mt-10 rounded-3xl p-5 sm:p-8">
                <LinkChecker />
              </div>
            </Reveal>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="scroll-mt-20 px-5 py-20 sm:px-8" aria-labelledby="how-title">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <SectionHeading
                id="how-title"
                eyebrow="How it works"
                title="From a score to a decision a person can defend"
              />
            </Reveal>
            <ol className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <Reveal delay={i * 0.06} className="h-full">
                    <div className="glass relative h-full rounded-2xl p-6">
                      <div className="flex items-center justify-between">
                        <span className="grid h-10 w-10 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/[0.08] text-cyan-200">
                          <s.icon className="h-5 w-5" aria-hidden />
                        </span>
                        <span className="font-mono text-xs text-slate-500">0{i + 1}</span>
                      </div>
                      <h3 className="mt-5 text-lg font-semibold text-white">{s.title}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-400">{s.body}</p>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 px-5 py-20 sm:px-8" aria-labelledby="features-title">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <SectionHeading
                id="features-title"
                eyebrow="What's inside"
                title="Built for the analyst's desk"
                body="Everything an investigator needs to understand an alert quickly — and everything an evaluator needs to trust the model behind it."
              />
            </Reveal>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f, i) => (
                <Reveal key={f.title} delay={(i % 3) * 0.05} className="h-full">
                  <div className="group glass h-full rounded-2xl p-6 transition hover:border-white/15">
                    <span className="grid h-10 w-10 place-items-center rounded-xl border border-violet-300/20 bg-violet-300/[0.08] text-violet-200 transition group-hover:scale-105">
                      <f.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <h3 className="mt-5 text-base font-semibold text-white">{f.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Principles */}
        <section id="principles" className="scroll-mt-20 px-5 py-20 sm:px-8" aria-labelledby="principles-title">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <SectionHeading
                id="principles-title"
                eyebrow="Responsible use"
                title="Decision support — never an automatic verdict"
                body="Fraud tools affect real people. These principles are built into the product, not just written in a policy."
              />
            </Reveal>
            <div className="mt-12 grid gap-4 md:grid-cols-2">
              {PRINCIPLES.map((p, i) => (
                <Reveal key={p.title} delay={(i % 2) * 0.05} className="h-full">
                  <div className="glass flex h-full gap-4 rounded-2xl p-6">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-emerald-300/20 bg-emerald-300/[0.08] text-emerald-200">
                      <p.icon className="h-5 w-5" aria-hidden />
                    </span>
                    <div>
                      <h3 className="text-base font-semibold text-white">{p.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{p.body}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Project */}
        <section id="project" className="scroll-mt-20 px-5 py-20 sm:px-8" aria-labelledby="project-title">
          <div className="mx-auto max-w-6xl">
            <Reveal>
              <div className="glass relative overflow-hidden rounded-3xl p-6 sm:p-10">
                <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" aria-hidden />
                <div className="relative grid gap-10 lg:grid-cols-[1fr_1.1fr]">
                  <div>
                    <p className="eyebrow text-cyan-300/90">The project</p>
                    <h2 id="project-title" className="mt-3 text-3xl font-semibold tracking-tight text-white">
                      FinTrac
                    </h2>
                    <p className="mt-4 text-base leading-relaxed text-slate-300">
                      Final Year Project, Department of Computer Science, University of Karachi — BS Computer Science.
                    </p>
                    <p className="mt-3 text-sm leading-relaxed text-slate-400">
                      An explainable machine-learning system that flags suspicious financial transactions, explains each
                      alert, supports human-led investigation and helps people recognise scam links and messages.
                    </p>
                    <div className="mt-6 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-300/10 text-cyan-200">
                        <GraduationCap className="h-5 w-5" aria-hidden />
                      </span>
                      <div>
                        <p className="text-xs text-slate-400">Supervisor</p>
                        <p className="text-sm font-medium text-white">Dr. Nadeem Mahmood</p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-200">
                      <Users className="h-4 w-4 text-slate-400" aria-hidden /> Team
                    </p>
                    <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                      {TEAM.map((m) => (
                        <li key={m.name} className="rounded-2xl border border-white/[0.08] bg-ink-950/40 p-4">
                          <span
                            className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-cyan-300/30 to-violet-400/30 text-sm font-semibold text-white"
                            aria-hidden
                          >
                            {m.name
                              .split(" ")
                              .filter((w) => w !== "Muhammad")
                              .slice(0, 2)
                              .map((w) => w[0])
                              .join("")}
                          </span>
                          <p className="mt-3 text-sm font-medium text-white">{m.name}</p>
                          <p className="text-xs text-slate-400">{m.role}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* CTA */}
        <section className="px-5 pb-24 pt-4 sm:px-8" aria-label="Get started">
          <Reveal>
            <div className="mx-auto flex max-w-4xl flex-col items-center rounded-3xl border border-cyan-300/15 bg-gradient-to-br from-cyan-400/[0.08] via-transparent to-violet-500/[0.08] px-6 py-12 text-center">
              <ShieldCheck className="h-8 w-8 text-cyan-200" aria-hidden />
              <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-3xl">See the console in action</h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
                Sign in with a demo analyst or supervisor account to work the alert queue, read explanations and run
                controlled test scenarios.
              </p>
              <ButtonLink href="/login" variant="primary" size="lg" className="mt-7">
                Open analyst console <ArrowRight className="h-4 w-4" aria-hidden />
              </ButtonLink>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-white/[0.06] px-5 py-10 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-3 max-w-md text-xs leading-relaxed text-slate-500">
              Final Year Project, Department of Computer Science, University of Karachi. Decision support only — FinTrac
              never blocks transactions or makes decisions about people. Demonstrated on synthetic data.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
            <a href="#check" className="hover:text-white">Link checker</a>
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#principles" className="hover:text-white">Responsible use</a>
            <Link href="/login" className="hover:text-white">Analyst console</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
