import { useEffect, useState } from 'react';
import { AlertTriangle, CalendarClock, PackageX, RefreshCw, TrendingDown } from 'lucide-react';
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
} from '../../components/ui';
import { formatDate, formatNumber } from '../../utils/format';

function AlertTable({ title, description, icon, items, emptyLabel, valueLabel }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader title={title} description={description} icon={icon} action={<Badge tone="neutral">{items.length}</Badge>} />
      <div className="px-5 pb-5 pt-4">
        {items.length ? (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[520px]">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th>On hand</th>
                  <th>{valueLabel}</th>
                  <th>Supplier</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <p className="font-semibold text-navy-800 dark:text-navy-100">{item.name}</p>
                      <p className="text-[11px] text-navy-400 dark:text-navy-500">{item.sku} · {item.location || '—'}</p>
                    </td>
                    <td>{item.categoryName || '—'}</td>
                    <td className="font-semibold">{formatNumber(item.quantity)} {item.unit}</td>
                    <td>
                      {valueLabel === 'Expiry'
                        ? formatDate(item.expiryDate)
                        : `reorder at ${formatNumber(item.reorderLevel)}`}
                    </td>
                    <td>{item.supplierName || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={icon} title={emptyLabel} className="py-8" />
        )}
      </div>
    </Card>
  );
}

export default function StockAlerts() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/stock/alerts');
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load alerts.'));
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
        <PageHeader eyebrow="Inventory" title="Stock alerts" />
        <Alert tone="error">{error}</Alert>
        <Button className="mt-4" onClick={load}>Try again</Button>
      </div>
    );
  }

  const { counts } = data;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={`${formatDate(data.today)} · Inventory health`}
        title="Stock alerts"
        description={`Items needing attention. Expiry alerts use a ${data.warningDays}-day warning window.`}
        actions={<Button variant="outline" onClick={load}><RefreshCw className="h-4 w-4" /> Refresh</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Out of stock" value={counts.outOfStock} icon={PackageX} tone="red" hint="Quantity is zero" />
        <StatCard label="Low stock" value={counts.lowStock} icon={TrendingDown} tone="gold" hint="At or below reorder level" />
        <StatCard label="Expiring soon" value={counts.expiringSoon} icon={CalendarClock} tone="sky" hint={`Within ${data.warningDays} days`} />
        <StatCard label="Expired" value={counts.expired} icon={AlertTriangle} tone="red" hint="Past expiry date" />
      </div>

      <div className="mt-5 space-y-5">
        <AlertTable
          title="Out of stock"
          description="These items cannot be served until restocked."
          icon={PackageX}
          items={data.outOfStock}
          emptyLabel="Nothing is out of stock"
          valueLabel="Reorder level"
        />
        <AlertTable
          title="Low stock"
          description="Reorder soon to avoid running out."
          icon={TrendingDown}
          items={data.lowStock}
          emptyLabel="All items are above their reorder level"
          valueLabel="Reorder level"
        />
        <AlertTable
          title="Expiring soon"
          description={`Expiry within ${data.warningDays} days — plan usage or promotions.`}
          icon={CalendarClock}
          items={data.expiringSoon}
          emptyLabel="No items expiring soon"
          valueLabel="Expiry"
        />
        <AlertTable
          title="Expired"
          description="Remove from stock and record waste."
          icon={AlertTriangle}
          items={data.expired}
          emptyLabel="No expired items"
          valueLabel="Expiry"
        />
      </div>
    </div>
  );
}
