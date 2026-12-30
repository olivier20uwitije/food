import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CalendarDays,
  CheckCircle2,
  Clock3,
  History,
  Megaphone,
  Moon,
  QrCode,
  Sparkles,
  Sun,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../../components/Avatar';
import FoodGallery from '../../components/FoodGallery';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  PageLoader,
  StatCard,
  buttonStyles,
} from '../../components/ui';
import {
  capitalize,
  formatCurrency,
  formatDate,
  formatTime,
  timeAgo,
  titleCase,
} from '../../utils/format';

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Kigali', hour: '2-digit', hour12: false }).format(new Date())
  );
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function MealStatusCard({ meal, label, icon: Icon, record, included }) {
  const collected = Boolean(record);
  return (
    <div
      className={`rounded-2xl border p-4 ${
        collected
          ? 'border-emerald-200 bg-emerald-50/70'
          : included
            ? 'border-navy-100 bg-white'
            : 'border-navy-100 bg-navy-50/50'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${collected ? 'bg-emerald-100 text-emerald-700' : 'bg-navy-50 text-navy-600'}`}>
          <Icon className="h-4.5 w-4.5" />
        </span>
        {collected ? (
          <Badge tone="success">
            <CheckCircle2 className="h-3 w-3" /> Collected
          </Badge>
        ) : included ? (
          <Badge tone="gold">Available</Badge>
        ) : (
          <Badge tone="neutral">Not included</Badge>
        )}
      </div>
      <h3 className="mt-3 text-base font-semibold text-navy-900">{label}</h3>
      <p className="mt-0.5 text-xs text-navy-400">
        {collected
          ? `Served at ${formatTime(record.served_at)}`
          : included
            ? 'Show your meal QR code at the restaurant'
            : 'Your current package does not include this meal'}
      </p>
      {!collected && included && (
        <Link
          to="/student/meal-card"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-navy-800 hover:text-navy-600"
        >
          Open meal card <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

export default function StudentOverview() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/students/dashboard');
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load your dashboard.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading) return <PageLoader />;

  if (error) {
    return (
      <div>
        <PageHeader eyebrow="Student portal" title="Overview" />
        <Alert tone="error" title="Dashboard unavailable">
          {error}
        </Alert>
        <Button className="mt-4" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  const lunchRecord = data.mealsToday.find((meal) => meal.mealType === 'lunch');
  const dinnerRecord = data.mealsToday.find((meal) => meal.mealType === 'dinner');
  const scope = data.subscription?.mealScope;
  const lunchIncluded = scope === 'both' || scope === 'lunch';
  const dinnerIncluded = scope === 'both' || scope === 'dinner';
  const firstName = user?.fullName?.split(' ')[0] || 'Student';
  const progress = data.subscription
    ? Math.min(100, Math.round((data.subscription.daysRemaining / data.subscription.durationDays) * 100))
    : 0;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={data.dateLabel}
        title={`${greeting()}, ${firstName}`}
        description="Here is your meal card status and the latest university updates for today."
        actions={
          <>
            <Link to="/student/assistant" className={buttonStyles('outline', 'md')}>
              <Sparkles className="h-4 w-4" /> Ask the assistant
            </Link>
            <Link to="/student/meal-card" className={buttonStyles('primary', 'md')}>
              <QrCode className="h-4 w-4" /> Show meal card
            </Link>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1.35fr_0.65fr]">
        <Card className="relative overflow-hidden bg-navy-950 border-navy-900 text-white">
          <div className="absolute -right-14 -top-14 h-52 w-52 rounded-full bg-gold-500/10 blur-3xl" />
          <div className="relative p-6 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <Avatar user={user} size="lg" rounded="rounded-2xl" className="ring-2 ring-white/20" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">Digital meal card</p>
                  <h2 className="mt-2 text-2xl font-semibold text-white">{user.fullName}</h2>
                  <p className="mt-1 text-sm text-navy-300">
                    {user.studentNumber} · {user.program}
                  </p>
                </div>
              </div>
              {data.subscription ? (
                <Badge tone="success" className="bg-emerald-400/15 text-emerald-300 ring-emerald-400/30">
                  Active plan
                </Badge>
              ) : (
                <Badge tone="danger" className="bg-red-400/15 text-red-300 ring-red-400/30">
                  No active plan
                </Badge>
              )}
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <MealStatusCard meal="lunch" label="Lunch" icon={Sun} record={lunchRecord} included={lunchIncluded} />
              <MealStatusCard meal="dinner" label="Dinner" icon={Moon} record={dinnerRecord} included={dinnerIncluded} />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Today's date</p>
                <p className="mt-1 flex items-center gap-2 text-sm font-medium text-white">
                  <CalendarDays className="h-4 w-4 text-gold-400" /> {data.dateLabel}
                </p>
              </div>
              <Link to="/student/meal-card" className={buttonStyles('gold', 'md')}>
                Generate QR code <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-400">Meal subscription</p>
              <h2 className="mt-2 text-xl font-semibold text-navy-900">
                {data.subscription ? data.subscription.packageName : 'No active subscription'}
              </h2>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
              <Wallet className="h-5 w-5" />
            </span>
          </div>

          {data.subscription ? (
            <>
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="font-medium text-navy-500">Valid until {formatDate(data.subscription.endDate)}</span>
                <span className="font-bold text-navy-900">{data.subscription.daysRemaining} days left</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
                <div className="h-full rounded-full bg-gold-500" style={{ width: `${progress}%` }} />
              </div>
              <dl className="mt-5 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-navy-400">Meals covered</dt>
                  <dd className="font-semibold text-navy-800">
                    {data.subscription.mealScope === 'both'
                      ? 'Lunch & dinner'
                      : capitalize(data.subscription.mealScope)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-navy-400">Plan price</dt>
                  <dd className="font-semibold text-navy-800">{formatCurrency(data.subscription.price)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-navy-400">Remaining today</dt>
                  <dd className="font-semibold text-navy-800">
                    {data.remainingMeals.length
                      ? data.remainingMeals.map((meal) => titleCase(meal)).join(' & ')
                      : 'All meals collected'}
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <Alert tone="warning" className="mt-4">
              Contact the restaurant or Finance Office to activate a meal plan.
            </Alert>
          )}

          <Link
            to="/student/history"
            className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:text-navy-500"
          >
            <History className="h-4 w-4" /> View full meal history
          </Link>
        </Card>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Meals this month" value={data.stats.monthMeals} icon={UtensilsCrossed} tone="navy" />
        <StatCard label="Total meals" value={data.stats.totalMeals} icon={CheckCircle2} tone="green" hint="All time verified meals" />
        <StatCard label="Lunch meals" value={data.stats.lunchTotal} icon={Sun} tone="gold" />
        <StatCard label="Dinner meals" value={data.stats.dinnerTotal} icon={Moon} tone="sky" />
      </div>

      <div className="mt-5">
        <FoodGallery />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <Card>
          <CardHeader
            title="Recent meals"
            description="Your latest verified meal collections."
            icon={History}
            action={
              <Link to="/student/history" className="text-xs font-semibold text-navy-600 hover:text-navy-900">
                View all
              </Link>
            }
          />
          <div className="px-5 pb-5 pt-4">
            {data.recentMeals.length ? (
              <ul className="divide-y divide-navy-50">
                {data.recentMeals.map((meal) => (
                  <li key={meal.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        meal.meal_type === 'lunch' ? 'bg-gold-50 text-gold-700' : 'bg-sky-50 text-sky-700'
                      }`}
                    >
                      {meal.meal_type === 'lunch' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-navy-800">{titleCase(meal.meal_type)}</p>
                      <p className="text-xs text-navy-400">
                        {formatDate(meal.meal_date)} · {formatTime(meal.served_at)}
                      </p>
                    </div>
                    <Badge tone="success">Served</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={UtensilsCrossed} title="No meals yet" description="Your verified meals will appear here." className="py-8" />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="University announcements"
            description="Official notices relevant to students."
            icon={Megaphone}
            action={
              <Link to="/student/assistant" className="text-xs font-semibold text-navy-600 hover:text-navy-900">
                Ask a question
              </Link>
            }
          />
          <div className="px-5 pb-5 pt-4">
            {data.announcements.length ? (
              <div className="space-y-3">
                {data.announcements.map((announcement) => (
                  <article key={announcement.id} className="rounded-xl border border-navy-100 bg-cream/60 p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-semibold text-navy-800">{announcement.title}</h3>
                      <span className="shrink-0 text-[10px] font-medium text-navy-300">{timeAgo(announcement.created_at)}</span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-navy-500">{announcement.body}</p>
                    <div className="mt-2">
                      <Badge tone="neutral">{titleCase(announcement.audience)}</Badge>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState icon={Megaphone} title="No announcements" description="Check back later for university updates." className="py-8" />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          { to: '/student/meal-card', icon: QrCode, title: 'Meal card', text: 'Generate a secure lunch or dinner code.' },
          { to: '/student/assistant', icon: Bot, title: 'University assistant', text: 'Ask about fees, exams, registration and services.' },
          { to: '/student/history', icon: History, title: 'Meal history', text: 'Review every verified lunch and dinner.' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center gap-4 rounded-2xl border border-navy-100 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-navy-200"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition group-hover:bg-navy-900 group-hover:text-gold-400">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-navy-800">{item.title}</p>
                <p className="mt-0.5 text-xs text-navy-400">{item.text}</p>
              </div>
              <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-navy-600" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
