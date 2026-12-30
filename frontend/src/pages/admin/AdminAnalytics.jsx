import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CreditCard,
  Moon,
  Sun,
  TrendingUp,
  Users,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import {
  Alert,
  Button,
  Card,
  CardHeader,
  EmptyState,
  FormField,
  Input,
  PageHeader,
  PageLoader,
  StatCard,
} from '../../components/ui';
import { BarChart, DonutChart, LineChart, ProgressBar } from '../../components/charts';
import { daysFromNow, todayISO } from '../stock/stockUtils';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';

export default function AdminAnalytics() {
  const [range, setRange] = useState({ from: daysFromNow(-29), to: todayISO() });
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/analytics/overview', { params: range });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load analytics.'));
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Administration"
        title="Financial analytics"
        description="Revenue, cost of goods, margins and stock value across the selected period."
      />

      <Card className="mb-5">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <FormField label="From" className="w-full sm:w-44">
            <Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
          </FormField>
          <FormField label="To" className="w-full sm:w-44">
            <Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </FormField>
          <Button variant="outline" onClick={load}>Apply</Button>
        </div>
      </Card>

      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : loading || !data ? (
        <PageLoader />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Revenue" value={formatCompactCurrency(data.summary.revenue)} icon={Wallet} tone="green" hint={`${data.summary.transactions} transactions`} />
            <StatCard label="Consumption cost" value={formatCompactCurrency(data.summary.consumptionCost)} icon={UtensilsCrossed} tone="gold" hint={`${formatCurrency(data.summary.costPerMeal)} per meal`} />
            <StatCard label="Gross margin" value={formatCompactCurrency(data.summary.grossMargin)} icon={TrendingUp} tone="sky" hint={`${data.summary.marginPercent}% margin`} />
            <StatCard label="Stock value" value={formatCompactCurrency(data.summary.stockValue)} icon={BarChart3} tone="navy" hint="Current inventory" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Meals served" value={formatNumber(data.summary.meals.total)} icon={UtensilsCrossed} tone="gold" hint={`${data.summary.meals.lunch} lunch · ${data.summary.meals.dinner} dinner`} />
            <StatCard label="Purchase spend" value={formatCompactCurrency(data.summary.purchaseSpend)} icon={CreditCard} tone="navy" hint={`${data.summary.purchaseCount} orders`} />
            <StatCard label="Pending payments" value={formatCompactCurrency(data.summary.pendingValue)} icon={CreditCard} tone="red" hint={`${data.summary.pendingPayments} awaiting`} />
            <StatCard label="New students" value={data.summary.newStudents} icon={Users} tone="sky" hint="Registered in range" />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.5fr_0.5fr]">
            <Card>
              <CardHeader title="Revenue trend" description="Completed payments per day." icon={TrendingUp} />
              <div className="px-5 pb-5 pt-4">
                <LineChart
                  data={data.revenueTrend.map((row) => ({ label: row.date, value: row.total }))}
                  color="#15803d"
                  formatValue={(value) => formatCompactCurrency(value)}
                  formatLabel={(label) => label?.slice(5)}
                />
              </div>
            </Card>
            <Card>
              <CardHeader title="Revenue by method" description="Payment channels." icon={Wallet} />
              <div className="px-5 pb-5 pt-4">
                <DonutChart
                  data={data.revenueByMethod.map((row) => ({ label: row.method, value: row.total }))}
                  centerLabel="Revenue"
                  centerValue={formatCompactCurrency(data.summary.revenue)}
                />
              </div>
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader title="Revenue by package" description="Top performing meal packages." icon={BarChart3} />
              <div className="px-5 pb-5 pt-4">
                {data.revenueByPackage.length ? (
                  <BarChart
                    data={data.revenueByPackage.map((row) => ({ label: row.name, value: row.total }))}
                    color="#395e8c"
                    formatValue={(value) => formatCompactCurrency(value)}
                  />
                ) : (
                  <EmptyState icon={BarChart3} title="No package revenue" className="py-8" />
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Purchase spend by category" description="Where procurement money goes." icon={CreditCard} />
              <div className="px-5 pb-5 pt-4">
                {data.purchasesByCategory.length ? (
                  <DonutChart data={data.purchasesByCategory.map((row) => ({ label: row.name, value: row.total }))} />
                ) : (
                  <EmptyState icon={CreditCard} title="No purchases in range" className="py-8" />
                )}
              </div>
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader title="Subscriptions" description="Active, expired and cancelled plans." icon={Users} />
              <div className="space-y-4 px-5 pb-5 pt-4">
                <ProgressBar label="Active" value={data.subscriptionCounts.active} max={data.subscriptionCounts.total} tone="green" />
                <ProgressBar label="Expired" value={data.subscriptionCounts.expired} max={data.subscriptionCounts.total} tone="gold" />
                <ProgressBar label="Cancelled" value={data.subscriptionCounts.cancelled} max={data.subscriptionCounts.total} tone="red" />
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-navy-50 p-3.5 dark:bg-navy-800">
                  <div className="flex items-center gap-2 text-sm text-navy-700 dark:text-navy-300">
                    <Sun className="h-4 w-4 text-gold-600" /> {data.summary.meals.lunch} lunches
                  </div>
                  <div className="flex items-center gap-2 text-sm text-navy-700 dark:text-navy-300">
                    <Moon className="h-4 w-4 text-sky-600" /> {data.summary.meals.dinner} dinners
                  </div>
                </div>
              </div>
            </Card>
            <Card>
              <CardHeader title="Top spending students" description="Highest paid students in range." icon={Users} />
              <div className="px-5 pb-5 pt-4">
                {data.topStudents.length ? (
                  <ul className="divide-y divide-navy-50 dark:divide-navy-800">
                    {data.topStudents.map((student) => (
                      <li key={`${student.studentNumber}-${student.name}`} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-navy-800 dark:text-navy-100">{student.name}</p>
                          <p className="text-[11px] text-navy-400 dark:text-navy-500">{student.studentNumber || '—'} · {student.transactions} payments</p>
                        </div>
                        <span className="text-sm font-bold text-navy-900 dark:text-white">{formatCurrency(student.total)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon={Users} title="No payments in range" className="py-8" />
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
