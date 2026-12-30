import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Download, Plus, Trash2, UtensilsCrossed } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  Select,
} from '../../components/ui';
import { BarChart, DonutChart, LineChart } from '../../components/charts';
import { formatCompactCurrency, formatCurrency, formatNumber } from '../../utils/format';
import { daysFromNow, todayISO } from './stockUtils';

const EXPORTS = [
  { type: 'inventory', label: 'Inventory valuation' },
  { type: 'movements', label: 'Stock movements' },
  { type: 'purchases', label: 'Purchases' },
  { type: 'consumption', label: 'Consumption' },
];

export default function StockReports() {
  const { toast } = useToast();
  const [range, setRange] = useState({ from: daysFromNow(-29), to: todayISO() });
  const [categoryId, setCategoryId] = useState('');
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rules, setRules] = useState([]);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({ mealType: 'all', itemId: '', quantity: '' });
  const [ruleErrors, setRuleErrors] = useState({});
  const [savingRule, setSavingRule] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/stock/reports', { params: { ...range, categoryId: categoryId || undefined } });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load reports.'));
    } finally {
      setLoading(false);
    }
  }, [range, categoryId]);

  const loadRules = useCallback(async () => {
    try {
      const response = await api.get('/stock/consumption-rules');
      setRules(response.data.data);
    } catch {
      // non-critical
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get('/stock/categories').then((r) => setCategories(r.data.data)).catch(() => {});
    api.get('/stock/items', { params: { limit: 100 } }).then((r) => setItems(r.data.data.items)).catch(() => {});
    loadRules();
  }, [loadRules]);

  async function download(type) {
    try {
      const response = await api.get('/stock/reports/export', {
        params: { type, ...range },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.download = `stock-${type}-${todayISO()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not export the report.'), 'error');
    }
  }

  async function addRule(event) {
    event.preventDefault();
    setSavingRule(true);
    setRuleErrors({});
    try {
      await api.post('/stock/consumption-rules', {
        mealType: ruleForm.mealType,
        itemId: Number(ruleForm.itemId),
        quantity: Number(ruleForm.quantity),
        active: true,
      });
      toast('Consumption rule added.');
      setRuleOpen(false);
      setRuleForm({ mealType: 'all', itemId: '', quantity: '' });
      loadRules();
    } catch (requestError) {
      setRuleErrors(getFieldErrors(requestError));
      toast(getErrorMessage(requestError, 'Could not add the rule.'), 'error');
    } finally {
      setSavingRule(false);
    }
  }

  async function deleteRule(id) {
    try {
      await api.delete(`/stock/consumption-rules/${id}`);
      toast('Consumption rule removed.');
      loadRules();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not remove the rule.'), 'error');
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Analytics"
        title="Stock reports"
        description="Valuation, movement, consumption and waste analysis with downloadable CSV exports."
      />

      <Card className="mb-5">
        <div className="flex flex-wrap items-end gap-3 p-4">
          <FormField label="From" className="w-full sm:w-44">
            <Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
          </FormField>
          <FormField label="To" className="w-full sm:w-44">
            <Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
          </FormField>
          <FormField label="Category" className="w-full sm:w-52">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </Select>
          </FormField>
          <div className="flex flex-wrap gap-2 pb-0.5">
            {EXPORTS.map((option) => (
              <Button key={option.type} variant="outline" size="sm" onClick={() => download(option.type)}>
                <Download className="h-3.5 w-3.5" /> {option.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : loading || !data ? (
        <PageLoader />
      ) : (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Stock valuation', value: formatCompactCurrency(data.valuationTotal) },
              { label: 'Purchases', value: formatCompactCurrency(data.purchases.total), hint: `${data.purchases.count} orders` },
              { label: 'Consumption value', value: formatCompactCurrency(data.consumption.totalValue) },
              { label: 'Waste value', value: formatCompactCurrency(data.waste.totalValue) },
            ].map((stat) => (
              <Card key={stat.label} className="p-5">
                <p className="text-xs font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{stat.label}</p>
                <p className="mt-2 text-2xl font-bold text-navy-900 dark:text-white">{stat.value}</p>
                {stat.hint && <p className="mt-1 text-xs text-navy-400 dark:text-navy-500">{stat.hint}</p>}
              </Card>
            ))}
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader title="Purchase trend" description="Value of received purchases over the range." icon={BarChart3} />
              <div className="px-5 pb-5 pt-4">
                <LineChart
                  data={data.purchases.trend.map((row) => ({ label: row.date, value: row.total }))}
                  color="#395e8c"
                  formatValue={(value) => formatCompactCurrency(value)}
                  formatLabel={(label) => label?.slice(5)}
                />
              </div>
            </Card>
            <Card>
              <CardHeader title="Stock valuation by category" description="Current value of active inventory." icon={BarChart3} />
              <div className="px-5 pb-5 pt-4">
                <DonutChart
                  data={data.valuation.map((row) => ({ label: row.name, value: row.value }))}
                  centerLabel="Total"
                  centerValue={formatCompactCurrency(data.valuationTotal)}
                />
              </div>
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <CardHeader title="Top consumption" description="Highest consumed items by quantity." icon={BarChart3} />
              <div className="px-5 pb-5 pt-4">
                {data.consumption.items.length ? (
                  <BarChart
                    data={data.consumption.items.slice(0, 8).map((row) => ({ label: row.name.split(' ')[0], value: row.quantity }))}
                    color="#c9a227"
                    formatValue={(value) => formatNumber(value)}
                  />
                ) : (
                  <EmptyState icon={BarChart3} title="No consumption in range" className="py-8" />
                )}
              </div>
            </Card>
            <Card>
              <CardHeader title="Waste by item" description="Value lost to waste and spoilage." icon={Trash2} />
              <div className="px-5 pb-5 pt-4">
                {data.waste.items.length ? (
                  <ul className="divide-y divide-navy-50 dark:divide-navy-800">
                    {data.waste.items.map((row) => (
                      <li key={row.name} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                        <span className="text-sm text-navy-700 dark:text-navy-300">{row.name}</span>
                        <span className="text-sm font-semibold text-navy-900 dark:text-white">
                          {formatNumber(row.quantity)} {row.unit} · {formatCurrency(row.value)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState icon={Trash2} title="No waste recorded" className="py-8" />
                )}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Consumption rules"
              description="Stock automatically deducted per verified meal."
              icon={UtensilsCrossed}
              action={<Button size="sm" variant="outline" onClick={() => { setRuleForm({ mealType: 'all', itemId: '', quantity: '' }); setRuleErrors({}); setRuleOpen(true); }}><Plus className="h-3.5 w-3.5" /> Add rule</Button>}
            />
            <div className="px-5 pb-5 pt-4">
              {rules.length ? (
                <div className="overflow-x-auto">
                  <table className="data-table min-w-[480px]">
                    <thead>
                      <tr>
                        <th>Meal</th>
                        <th>Item</th>
                        <th>Quantity per meal</th>
                        <th>Stock</th>
                        <th className="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rules.map((rule) => (
                        <tr key={rule.id}>
                          <td><Badge tone={rule.meal_type === 'all' ? 'neutral' : 'gold'}>{rule.meal_type}</Badge></td>
                          <td className="font-semibold">{rule.item_name}</td>
                          <td>{formatNumber(rule.quantity)} {rule.unit}</td>
                          <td>{formatNumber(rule.stock_quantity)} {rule.unit}</td>
                          <td>
                            <div className="flex justify-end">
                              <button type="button" onClick={() => deleteRule(rule.id)} className="rounded-lg p-2 text-navy-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400" aria-label="Delete rule">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon={UtensilsCrossed} title="No consumption rules" description="Add rules to deduct stock automatically when meals are served." className="py-8" />
              )}
            </div>
          </Card>
        </div>
      )}

      <Modal
        open={ruleOpen}
        onClose={() => setRuleOpen(false)}
        title="Add consumption rule"
        description="When a meal of the selected type is verified, this quantity is deducted automatically."
        footer={
          <>
            <Button variant="outline" onClick={() => setRuleOpen(false)} disabled={savingRule}>Cancel</Button>
            <Button onClick={addRule} loading={savingRule}>Add rule</Button>
          </>
        }
      >
        <form onSubmit={addRule} className="grid gap-4" noValidate>
          <FormField label="Meal type" required>
            <Select value={ruleForm.mealType} onChange={(e) => setRuleForm({ ...ruleForm, mealType: e.target.value })}>
              <option value="all">Every meal</option>
              <option value="lunch">Lunch only</option>
              <option value="dinner">Dinner only</option>
            </Select>
          </FormField>
          <FormField label="Stock item" required error={ruleErrors.itemId}>
            <Select value={ruleForm.itemId} onChange={(e) => setRuleForm({ ...ruleForm, itemId: e.target.value })} invalid={Boolean(ruleErrors.itemId)}>
              <option value="">Select an item</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>{item.name} ({item.unit})</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Quantity per meal" required error={ruleErrors.quantity}>
            <Input type="number" min="0" step="0.001" value={ruleForm.quantity} onChange={(e) => setRuleForm({ ...ruleForm, quantity: e.target.value })} invalid={Boolean(ruleErrors.quantity)} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
