import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  GraduationCap,
  LayoutDashboard,
  ScanLine,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { roleHome } from '../utils/format';
import { buttonStyles } from '../components/ui';

const features = [
  {
    icon: ScanLine,
    title: 'Secure QR verification',
    description:
      'Students generate short-lived, single-use QR codes. Restaurant staff scan and verify meal eligibility in seconds.',
  },
  {
    icon: Clock3,
    title: 'One lunch, one dinner',
    description:
      'Database-backed rules prevent duplicate collection and keep a reliable record of every meal served.',
  },
  {
    icon: Wallet,
    title: 'Subscriptions & payments',
    description:
      'Manage meal plans, record payments and activate student subscriptions through the administrator dashboard.',
  },
  {
    icon: LayoutDashboard,
    title: 'Clear dashboards',
    description:
      'Students see balances and history, staff see live service numbers, and administrators see the full picture.',
  },
  {
    icon: Bot,
    title: 'Bilingual AI assistant',
    description:
      'Approved university information in English and Kinyarwanda, with safe referrals when an answer is unavailable.',
  },
  {
    icon: ShieldCheck,
    title: 'Audited and protected',
    description:
      'Role-based access, password hashing, validation, audit logs and database transactions protect every action.',
  },
];

const roles = [
  {
    icon: GraduationCap,
    title: 'For students',
    text: 'View your meal entitlement, generate a secure QR code, check your history and ask the university assistant for help.',
    points: ['Digital meal card', 'Lunch & dinner history', 'AI university assistant'],
  },
  {
    icon: ScanLine,
    title: 'For restaurant staff',
    text: 'Verify a student with a camera scan or manual code, confirm eligibility and record lunch or dinner instantly.',
    points: ['Live QR scanner', 'Eligibility checks', 'Daily service records'],
  },
  {
    icon: ClipboardCheck,
    title: 'For administrators',
    text: 'Manage students, staff, packages, payments, announcements, AI content and reports from one professional console.',
    points: ['Student & staff records', 'Payments & subscriptions', 'Reports and audit trail'],
  },
];

export default function Landing() {
  const { user } = useAuth();
  const primaryTarget = user ? roleHome(user.role) : '/login';

  return (
    <div className="min-h-screen bg-cream">
      <header className="sticky top-0 z-40 border-b border-navy-100 bg-white/85 backdrop-blur-lg">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="UniMeal home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-xl font-bold leading-none text-navy-900">UniMeal</span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.18em] text-navy-400">
                University Services
              </span>
            </span>
          </Link>
          <nav className="hidden items-center gap-7 text-sm font-medium text-navy-600 md:flex" aria-label="Landing navigation">
            <a href="#features" className="transition hover:text-navy-900">Features</a>
            <a href="#roles" className="transition hover:text-navy-900">For every role</a>
            <a href="#assistant" className="transition hover:text-navy-900">AI Assistant</a>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link to={primaryTarget} className={buttonStyles('primary', 'md')}>
                Dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className={buttonStyles('ghost', 'md', 'hidden sm:inline-flex')}>
                  Sign in
                </Link>
                <Link to="/login" className={buttonStyles('primary', 'md')}>
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-navy-950 bg-university-grid">
        <div className="absolute -left-32 top-10 h-72 w-72 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="absolute -right-24 bottom-0 h-80 w-80 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-24">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-gold-300">
              <Sparkles className="h-3.5 w-3.5" /> Official university platform
            </span>
            <h1 className="mt-6 max-w-xl text-4xl font-semibold leading-[1.08] text-white sm:text-5xl lg:text-6xl">
              One digital card.
              <span className="block text-gold-400">Every meal, verified.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-navy-200 sm:text-lg">
              Replace paper meal slips with a secure university meal card. Students verify with a QR code,
              staff serve with confidence, and administrators keep every record accurate.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={primaryTarget} className={buttonStyles('gold', 'lg', 'min-w-[10rem]')}>
                {user ? 'Open dashboard' : 'Sign in to UniMeal'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-9 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
              {[
                ['Lunch + dinner', 'Once per day'],
                ['< 3 seconds', 'Typical verification'],
                ['EN / RW', 'AI assistance'],
              ].map(([value, label]) => (
                <div key={label}>
                  <p className="font-display text-lg font-semibold text-white">{value}</p>
                  <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wider text-navy-300">{label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-sm animate-fade-up lg:justify-self-end">
            <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-gold-400/20 to-transparent blur-2xl" />
            <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-gradient-to-br from-white via-cream to-gold-50 p-5 shadow-2xl">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-700">University Meal Card</p>
                  <p className="mt-1.5 font-display text-xl font-semibold text-navy-900">Alice Uwase</p>
                  <p className="text-xs font-medium text-navy-500">REG-2026-001 · Computer Science</p>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-gold-400">
                  <UtensilsCrossed className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-5 rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-navy-700">Scan to serve</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Active
                  </span>
                </div>
                <div className="mt-3 flex justify-center">
                  <QRCodeSVG value="MEALCARD:demo.securedigitalmealcard" size={152} fgColor="#0b2545" bgColor="#ffffff" level="M" />
                </div>
                <p className="mt-3 text-center text-[10px] font-medium text-navy-400">
                  Refreshes automatically · Single use
                </p>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Lunch</p>
                  <p className="mt-0.5 text-xs font-semibold text-emerald-800">Available</p>
                </div>
                <div className="rounded-xl border border-navy-100 bg-navy-50 px-3 py-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Dinner</p>
                  <p className="mt-0.5 text-xs font-semibold text-navy-700">Not yet served</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between rounded-xl bg-navy-900 px-4 py-3 text-white">
                <span className="text-[11px] font-medium text-navy-200">Full Meal Plan</span>
                <span className="text-[11px] font-semibold text-gold-300">24 days left</span>
              </div>
            </div>
            <div className="absolute -bottom-4 -left-5 rounded-xl border border-white/10 bg-navy-900 px-3.5 py-2.5 text-white shadow-xl">
              <p className="flex items-center gap-2 text-[11px] font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Meal verified · 12:14
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold-600">Everything in one place</p>
          <h2 className="mt-3 text-3xl font-semibold text-navy-900 sm:text-4xl">
            Built for reliable campus meal service
          </h2>
          <p className="mt-3 text-sm leading-6 text-navy-500 sm:text-base">
            From the student's meal card to the restaurant scanner and the administrator's reports, each part of
            the system is connected to the same secure database.
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="group rounded-2xl border border-navy-100 bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:border-navy-200">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-800 transition group-hover:bg-navy-900 group-hover:text-gold-400">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-navy-900">{feature.title}</h3>
                <p className="mt-2 text-sm leading-6 text-navy-500">{feature.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      <section id="roles" className="border-y border-navy-100 bg-white">
        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-gold-600">Role-based access</p>
              <h2 className="mt-3 text-3xl font-semibold text-navy-900 sm:text-4xl">A focused experience for every user</h2>
            </div>
            <p className="max-w-md text-sm leading-6 text-navy-500">
              Secure authentication ensures each person only sees the tools and records relevant to their role.
            </p>
          </div>
          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {roles.map((role, index) => {
              const Icon = role.icon;
              return (
                <article
                  key={role.title}
                  className={`relative overflow-hidden rounded-2xl border p-6 ${
                    index === 0
                      ? 'border-navy-800 bg-navy-950 text-white'
                      : 'border-navy-100 bg-cream text-navy-900'
                  }`}
                >
                  {index === 0 && <div className="absolute right-0 top-0 h-32 w-32 rounded-full bg-gold-500/10 blur-2xl" />}
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      index === 0 ? 'bg-gold-500 text-navy-950' : 'bg-white text-navy-700 shadow-sm'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-xl font-semibold">{role.title}</h3>
                  <p className={`mt-2 text-sm leading-6 ${index === 0 ? 'text-navy-200' : 'text-navy-500'}`}>
                    {role.text}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {role.points.map((point) => (
                      <li
                        key={point}
                        className={`flex items-center gap-2 text-xs font-medium ${
                          index === 0 ? 'text-navy-100' : 'text-navy-600'
                        }`}
                      >
                        <CheckCircle2 className={`h-4 w-4 ${index === 0 ? 'text-gold-400' : 'text-emerald-600'}`} />
                        {point}
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="assistant" className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="overflow-hidden rounded-3xl border border-navy-100 bg-white shadow-card">
          <div className="grid lg:grid-cols-[0.95fr_1.05fr]">
            <div className="bg-navy-950 bg-university-grid p-8 text-white sm:p-10 lg:p-12">
              <span className="inline-flex items-center gap-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-300">
                <Bot className="h-3.5 w-3.5" /> University AI Assistant
              </span>
              <h2 className="mt-5 text-3xl font-semibold leading-tight sm:text-4xl">
                Approved information, in the language students use.
              </h2>
              <p className="mt-4 text-sm leading-6 text-navy-200">
                The assistant answers from content managed by university administrators — not from unverified
                guesses. Ask about academic policies, courses, timetables, examinations, registration, fees,
                campus services, announcements or restaurant information.
              </p>
              <ul className="mt-6 space-y-3">
                {[
                  'English and Kinyarwanda responses',
                  'References the responsible university office',
                  'Never invents an answer when information is missing',
                  'Knowledge content managed from the admin dashboard',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm text-navy-100">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-navy-200">
                  <BookOpen className="h-4 w-4 text-gold-300" /> Academic policies
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-navy-200">
                  <Clock3 className="h-4 w-4 text-gold-300" /> Timetables
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-3 py-2 text-xs font-medium text-navy-200">
                  <Wallet className="h-4 w-4 text-gold-300" /> Fees
                </span>
              </div>
            </div>
            <div className="p-6 sm:p-8 lg:p-10">
              <div className="rounded-2xl border border-navy-100 bg-cream/70 p-4">
                <div className="flex items-center gap-3 border-b border-navy-100 pb-4">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400">
                    <Bot className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-navy-900">UniMeal Assistant</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-emerald-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Online · University-approved
                    </p>
                  </div>
                  <span className="ml-auto rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-navy-500 ring-1 ring-navy-100">
                    EN / RW
                  </span>
                </div>
                <div className="space-y-3 py-4">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-navy-900 px-4 py-2.5 text-xs leading-5 text-white">
                    How do I register for a new semester?
                  </div>
                  <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-navy-100 bg-white px-4 py-3 text-xs leading-5 text-navy-600 shadow-sm">
                    Log in to the student portal, open Registration, confirm your programme and year, select your
                    modules and submit. Pay the required fee before the deadline, then check that your modules show
                    Registered.
                    <div className="mt-2.5 flex items-center gap-1.5 border-t border-navy-50 pt-2.5 text-[10px] font-semibold text-navy-500">
                      <GraduationCap className="h-3.5 w-3.5 text-gold-600" /> Registrar's Office · registrar@ku.ac.rw
                    </div>
                  </div>
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-navy-900 px-4 py-2.5 text-xs leading-5 text-white">
                    Amafaranga y'ishuri nishyura nte?
                  </div>
                  <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-navy-100 bg-white px-4 py-3 text-xs leading-5 text-navy-600 shadow-sm">
                    Wishyura ukoresheje konti ya banki yemewe cyangwa mobile money, ukoresheje nimero yawe
                    y'umunyeshuri nk'icyerekezo. Nyuma yo kwishyura, ohereza fagitire kuri portal.
                  </div>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2">
                  <span className="flex-1 text-[11px] text-navy-300">Ask about university services...</span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-900 text-white">
                    <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-900 to-navy-800 px-6 py-10 text-center shadow-soft sm:px-12 sm:py-12">
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-gold-400/10 blur-2xl" />
          <h2 className="relative text-2xl font-semibold text-white sm:text-3xl">
            Ready to use your digital meal card?
          </h2>
          <p className="relative mx-auto mt-2 max-w-xl text-sm text-navy-200">
            Sign in to view your meals and entitlement, or ask your administrator for an account.
          </p>
          <div className="relative mt-6 flex flex-wrap justify-center gap-3">
            <Link to={primaryTarget} className={buttonStyles('gold', 'lg')}>
              {user ? 'Go to dashboard' : 'Sign in'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-navy-100 bg-white">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-center sm:flex-row sm:px-6 sm:text-left lg:px-8">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-gold-400">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-navy-900">UniMeal</p>
              <p className="text-[11px] text-navy-400">University Digital Meal Card & Information System</p>
            </div>
          </div>
          <p className="text-[11px] text-navy-300">
            Demo university information is illustrative. Update it from the admin knowledge dashboard.
          </p>
        </div>
      </footer>
    </div>
  );
}
