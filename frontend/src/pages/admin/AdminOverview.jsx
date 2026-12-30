import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock3,
  CreditCard,
  Megaphone,
  Moon,
  Package,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
  UtensilsCrossed,
  Wallet,
  UserCog,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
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
import { capitalize, formatCurrency, formatDate, formatTime, timeAgo, titleCase } from '../../utils/format';

function TrendChart({ trend }) {
  const max = Math.max(1, ...trend.map((day) => day.total));
  return (
    <div>
      <div className="flex items-center gap-4 text-[10px] font-semibold uppercase tracking-wider text-navy-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-gold-500" /> Lunch
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-sky-500" /> Dinner
        </span>
      </div>
      <div className="mt-4 flex h-48 items-end gap-2 sm:gap-3">
        {trend.map((day) => {
          const label = new Date(`${day.date}T12:00:00Z`).toLocaleDateString('en-GB', {
            weekday: 'short',
          });
          return (
            <div key={day.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
              <div className="relative flex w-full flex-1 items-end justify-center gap-1">
                <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-navy-950 px-2 py-1 text-[10px] font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                  {day.total} meals
                </span>
                <div
                  className="w-2.5 rounded-t bg-gold-500 transition group-hover:bg-gold-400 sm:w-3.5"
                  style={{ height: `${day.lunch ? Math.max(5, (day.lunch / max) * 100) : 2}%` }}
                  title={`${day.lunch} lunches`}
                />
                <div
                  className="w-2.5 rounded-t bg-sky-500 transition group-hover:bg-sky-400 sm:w-3.5"
                  style={{ height: `${day.dinner ? Math.max(5, (day.dinner / max) * 100) : 2}%` }}
                  title={`${day.dinner} dinners`}
                />
              </div>
              <span className="text-[10px] font-medium text-navy-400">{label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminOverview() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/admin/stats');
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load the administration overview.'));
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
        <PageHeader eyebrow="Administration" title="System overview" />
        <Alert tone="error">{error}</Alert>
        <Button className="mt-4" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  const counts = data.counts;
  const totalToday = Math.max(1, counts.lunchToday + counts.dinnerToday);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={`${formatDate(data.today)} · University administration`}
        title="System overview"
        description="Live meal service, subscriptions, payments and information management at a glance."
        actions={
          <>
            <Button variant="outline" onClick={load}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Link to="/admin/payments" className={buttonStyles('primary', 'md')}>
              <CreditCard className="h-4 w-4" /> Record payment
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active students" value={counts.students} icon={Users} tone="navy" hint="Active student accounts" />
        <StatCard label="Active subscriptions" value={counts.activeSubscriptions} icon={UtensilsCrossed} tone="green" hint="Covering today" />
        <StatCard label="Meals today" value={counts.mealsToday} icon={CheckCircle2} tone="gold" hint={`${counts.lunchToday} lunch · ${counts.dinnerToday} dinner`} />
        <StatCard label="Revenue this month" value={formatCurrency(counts.revenueThisMonth)} icon={Wallet} tone="sky" hint="Completed payments" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Restaurant staff" value={counts.staff} icon={UserCog} tone="navy" />
        <StatCard label="Pending payments" value={counts.pendingPayments} icon={CreditCard} tone="red" />
        <StatCard label="AI knowledge entries" value={counts.knowledgeEntries} icon={Bot} tone="sky" />
        <StatCard label="Active announcements" value={counts.activeAnnouncements} icon={Megaphone} tone="gold" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
        <Card>
          <CardHeader
            title="Meal service trend"
            description="Verified lunch and dinner collections over the last seven days."
            icon={UtensilsCrossed}
            action={<Badge tone="neutral">Last 7 days</Badge>}
          />
          <div className="px-5 pb-5 pt-4">
            <TrendChart trend={data.trend} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Today's service" description="Current meal split." icon={Clock3} />
          <div className="space-y-4 px-5 pb-5 pt-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium text-navy-700">
                  <Sun className="h-4 w-4 text-gold-600" /> Lunch
                </span>
                <span className="font-bold text-navy-900">{counts.lunchToday}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-navy-100">
                <div className="h-full rounded-full bg-gold-500" style={{ width: `${(counts.lunchToday / totalToday) * 100}%` }} />
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 font-medium text-navy-700">
                  <Moon className="h-4 w-4 text-sky-600" /> Dinner
                </span>
                <span className="font-bold text-navy-900">{counts.dinnerToday}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-navy-100">
                <div className="h-full rounded-full bg-sky-500" style={{ width: `${(counts.dinnerToday / totalToday) * 100}%` }} />
              </div>
            </div>
            <div className="rounded-xl bg-cream p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Total served today</p>
              <p className="mt-1 font-display text-3xl font-semibold text-navy-900">{counts.mealsToday}</p>
              <p className="mt-0.5 text-[11px] text-navy-400">Each student is limited to one lunch and one dinner.</p>
            </div>
            <Link to="/admin/meals" className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:text-navy-500">
              View all meal records <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Recent meals"
            description="Latest verified collections across campus."
            icon={CheckCircle2}
            action={
              <Link to="/admin/meals" className="text-xs font-semibold text-navy-600 hover:text-navy-900">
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
                      <p className="truncate text-sm font-semibold text-navy-800">{meal.full_name}</p>
                      <p className="text-[11px] text-navy-400">
                        {meal.student_number} · {titleCase(meal.meal_type)} · {formatDate(meal.meal_date)}
                      </p>
                    </div>
                    <span className="text-[10px] font-medium text-navy-400">{formatTime(meal.served_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={UtensilsCrossed} title="No meals served yet" className="py-8" />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent system activity"
            description="The latest audited actions."
            icon={ShieldCheck}
            action={
              <Link to="/admin/audit" className="text-xs font-semibold text-navy-600 hover:text-navy-900">
                Audit logs
              </Link>
            }
          />
          <div className="px-5 pb-5 pt-4">
            {data.recentAudit.length ? (
              <ul className="divide-y divide-navy-50">
                {data.recentAudit.map((entry) => (
                  <li key={entry.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-500">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-navy-800">{capitalize(entry.action)}</p>
                      <p className="mt-0.5 text-[11px] text-navy-400">
                        {entry.actor_name || 'System'} · {entry.entity}
                      </p>
                    </div>
                    <span className="text-[10px] font-medium text-navy-300">{timeAgo(entry.created_at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={ShieldCheck} title="No activity yet" className="py-8" />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          { to: '/admin/students', icon: Users, title: 'Manage students', text: 'Accounts, plans and status.' },
          { to: '/admin/packages', icon: Package, title: 'Meal packages', text: 'Plans, pricing and duration.' },
          { to: '/admin/knowledge', icon: Bot, title: 'AI knowledge base', text: 'Approved information and answers.' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center gap-4 rounded-2xl border border-navy-100 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-navy-200"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition group-hover:bg-navy-900 group-hover:text-gold-400">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-navy-800">{item.title}</p>
                <p className="mt-0.5 text-xs text-navy-400">{item.text}</p>
              </div>
              <ArrowRight className="ml-auto h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
