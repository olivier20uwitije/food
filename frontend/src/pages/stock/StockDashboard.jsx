import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CalendarClock,
  PackageX,
  RefreshCw,
  ShoppingCart,
  TrendingDown,
  Wallet,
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
import { BarChart, DonutChart, LineChart } from '../../components/charts';
import { formatCompactCurrency, formatDate, formatNumber, timeAgo } from '../../utils/format';
import { movementMeta } from './stockUtils';

export default function StockDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/stock/dashboard');
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load the stock dashboard.'));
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
        <PageHeader eyebrow="Restaurant operations" title="Stock dashboard" />
        <Alert tone="error">{error}</Alert>
        <Button className="mt-4" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }

  const { counts } = data;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={`${formatDate(data.today)} · Restaurant operations`}
        title="Stock dashboard"
        description="Live inventory value, movement, consumption and alerts across the restaurant store."
        actions={
          <>
            <Button variant="outline" onClick={load}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Link to="/stock/purchases" className={buttonStyles('primary', 'md')}>
              <ShoppingCart className="h-4 w-4" /> Record purchase
            </Link>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Stock value"
          value={formatCompactCurrency(counts.stockValue)}
          icon={Wallet}
          tone="navy"
          hint={`${counts.activeItems} active items`}
        />
        <StatCard
          label="Low stock"
          value={counts.lowStock}
          icon={TrendingDown}
          tone="gold"
          hint="At or below reorder level"
        />
        <StatCard
          label="Out of stock"
          value={counts.outOfStock}
          icon={PackageX}
          tone="red"
          hint="Needs immediate restock"
        />
        <StatCard
          label="Expiring soon"
          value={counts.expiring}
          icon={CalendarClock}
          tone="sky"
          hint={`${counts.expired} already expired`}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Purchases this month" value={counts.purchasesThisMonth} icon={ShoppingCart} tone="navy" hint={formatCompactCurrency(counts.purchasesValueThisMonth)} />
        <StatCard label="Consumption this month" value={formatNumber(counts.consumptionThisMonth)} icon={Boxes} tone="gold" hint={formatCompactCurrency(counts.consumptionValueThisMonth)} />
        <StatCard label="Tracked items" value={counts.items} icon={Boxes} tone="sky" />
        <StatCard label="Alerts" value={counts.lowStock + counts.outOfStock + counts.expiring + counts.expired} icon={AlertTriangle} tone="red" hint="Across all categories" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
        <Card>
          <CardHeader
            title="Consumption trend"
            description="Quantity of stock consumed over the last 14 days."
            icon={Boxes}
            action={<Badge tone="neutral">Last 14 days</Badge>}
          />
          <div className="px-5 pb-5 pt-4">
            <LineChart
              data={data.consumptionTrend.map((day) => ({ label: day.date, value: day.quantity }))}
              formatValue={(value) => formatNumber(value)}
              formatLabel={(label) => label?.slice(5)}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Value by category" description="Where the stock value sits." icon={Wallet} />
          <div className="px-5 pb-5 pt-4">
            <DonutChart
              data={data.valueByCategory.map((row) => ({ label: row.name, value: row.value }))}
              centerLabel="Total value"
              centerValue={formatCompactCurrency(counts.stockValue)}
            />
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader
            title="Low stock alerts"
            description="Items that need restocking."
            icon={AlertTriangle}
            action={
              <Link to="/stock/alerts" className="text-xs font-semibold text-navy-600 hover:text-navy-900 dark:text-navy-300">
                View all
              </Link>
            }
          />
          <div className="px-5 pb-5 pt-4">
            {data.lowStockList.length ? (
              <ul className="space-y-3">
                {data.lowStockList.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-800 dark:text-navy-100">{item.name}</p>
                      <p className="text-[11px] text-navy-400 dark:text-navy-500">{item.sku}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-navy-900 dark:text-white">
                        {formatNumber(item.quantity)} {item.unit}
                      </p>
                      <p className="text-[11px] text-navy-400 dark:text-navy-500">reorder at {formatNumber(item.reorderLevel)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Boxes} title="All items healthy" description="No items are below their reorder level." className="py-8" />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Top consumption" description="Most consumed items in 30 days." icon={Boxes} />
          <div className="px-5 pb-5 pt-4">
            {data.topConsumption.length ? (
              <BarChart
                data={data.topConsumption.map((row) => ({ label: row.name.split(' ')[0], value: row.quantity }))}
                color="#c9a227"
                formatValue={(value) => formatNumber(value)}
              />
            ) : (
              <EmptyState icon={Boxes} title="No consumption yet" className="py-8" />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Recent movements"
            description="Latest stock transactions."
            icon={Boxes}
            action={
              <Link to="/stock/movements" className="text-xs font-semibold text-navy-600 hover:text-navy-900 dark:text-navy-300">
                View all
              </Link>
            }
          />
          <div className="px-5 pb-5 pt-4">
            {data.recentMovements.length ? (
              <ul className="divide-y divide-navy-50 dark:divide-navy-800">
                {data.recentMovements.map((movement) => {
                  const meta = movementMeta(movement.movement_type);
                  const Icon = meta.icon;
                  return (
                    <li key={movement.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 text-navy-600 dark:bg-navy-800 dark:text-navy-300">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-navy-800 dark:text-navy-100">{movement.item_name}</p>
                        <p className="text-[10px] text-navy-400 dark:text-navy-500">
                          {meta.label} · {timeAgo(movement.created_at)}
                        </p>
                      </div>
                      <span className="text-xs font-bold text-navy-700 dark:text-navy-200">
                        {meta.sign}
                        {formatNumber(movement.quantity)} {movement.unit}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState icon={Boxes} title="No movements yet" className="py-8" />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-3">
        {[
          { to: '/stock/items', icon: Boxes, title: 'Manage stock items', text: 'Add, edit and value inventory.' },
          { to: '/stock/purchases', icon: ShoppingCart, title: 'Record purchases', text: 'Receive supplier deliveries.' },
          { to: '/stock/reports', icon: Wallet, title: 'Generate reports', text: 'Consumption, waste and valuation.' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center gap-4 rounded-2xl border border-navy-100 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:border-navy-200 dark:border-navy-800 dark:bg-navy-900 dark:hover:border-navy-700"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700 transition group-hover:bg-navy-900 group-hover:text-gold-400 dark:bg-navy-800 dark:text-navy-200">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-navy-800 dark:text-navy-100">{item.title}</p>
                <p className="mt-0.5 text-xs text-navy-400 dark:text-navy-500">{item.text}</p>
              </div>
              <ArrowRight className="ml-auto h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5 dark:text-navy-600" />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
