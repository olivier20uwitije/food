import { useCallback, useEffect, useState } from 'react';
import { Plus, ShoppingCart, Trash2 } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  Spinner,
  Textarea,
} from '../../components/ui';
import { formatCurrency, formatDate, formatNumber } from '../../utils/format';
import { PURCHASE_STATUS, todayISO } from './stockUtils';

const EMPTY_LINE = { itemId: '', quantity: '', unitCost: '', expiryDate: '' };

export default function StockPurchases() {
  const { toast } = useToast();
  const [purchases, setPurchases] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1 });
  const [suppliers, setSuppliers] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ search: '', status: '', page: 1 });

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState({ supplierId: '', invoiceNumber: '', purchaseDate: todayISO(), status: 'received', notes: '', lines: [{ ...EMPTY_LINE }] });
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/stock/purchases', { params: { ...filters, limit: 12 } });
      const payload = response.data.data;
      setPurchases(payload.items);
      setMeta({ page: payload.page, totalPages: payload.totalPages });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load purchases.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get('/stock/suppliers', { params: { limit: 100 } }).then((r) => setSuppliers(r.data.data.items)).catch(() => {});
    api.get('/stock/items', { params: { limit: 100 } }).then((r) => setItems(r.data.data.items)).catch(() => {});
  }, []);

  function openCreate() {
    setForm({ supplierId: '', invoiceNumber: '', purchaseDate: todayISO(), status: 'received', notes: '', lines: [{ ...EMPTY_LINE }] });
    setFieldErrors({});
    setFormOpen(true);
  }

  function updateLine(index, field, value) {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line, i) => (i === index ? { ...line, [field]: value } : line)),
    }));
  }

  function addLine() {
    setForm((current) => ({ ...current, lines: [...current.lines, { ...EMPTY_LINE }] }));
  }

  function removeLine(index) {
    setForm((current) => ({ ...current, lines: current.lines.filter((_, i) => i !== index) }));
  }

  const estimatedTotal = form.lines.reduce(
    (sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0),
    0
  );

  async function submit(event) {
    event.preventDefault();
    const lines = form.lines.filter((line) => line.itemId && Number(line.quantity) > 0);
    if (!lines.length) {
      toast('Add at least one purchase line.', 'error');
      return;
    }
    setSaving(true);
    setFieldErrors({});
    try {
      await api.post('/stock/purchases', {
        supplierId: form.supplierId || undefined,
        invoiceNumber: form.invoiceNumber || undefined,
        purchaseDate: form.purchaseDate,
        status: form.status,
        notes: form.notes || undefined,
        items: lines.map((line) => ({
          itemId: Number(line.itemId),
          quantity: Number(line.quantity),
          unitCost: Number(line.unitCost) || 0,
          expiryDate: line.expiryDate || undefined,
        })),
      });
      toast('Purchase recorded.');
      setFormOpen(false);
      load();
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      toast(getErrorMessage(requestError, 'Could not record the purchase.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(purchase) {
    setDetail({ loading: true, purchase });
    setDetailLoading(true);
    try {
      const response = await api.get(`/stock/purchases/${purchase.id}`);
      setDetail({ ...response.data.data, loading: false });
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not load purchase.'), 'error');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function changeStatus(purchase, status) {
    try {
      await api.patch(`/stock/purchases/${purchase.id}/status`, { status });
      toast(`Purchase marked ${status}.`);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not update status.'), 'error');
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await api.delete(`/stock/purchases/${confirm.id}`);
      toast('Purchase deleted.');
      setConfirm(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not delete the purchase.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Procurement"
        title="Purchases"
        description="Supplier deliveries. Receiving a purchase automatically increases stock and updates unit costs."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New purchase
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-navy-50 p-4 dark:border-navy-800">
          <SearchInput
            value={filters.search}
            onChange={(value) => setFilters((f) => ({ ...f, search: value, page: 1 }))}
            placeholder="Search invoice or supplier"
            className="w-full sm:w-72"
          />
          <Select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} className="w-full sm:w-48">
            <option value="">All statuses</option>
            {Object.entries(PURCHASE_STATUS).map(([key, value]) => (
              <option key={key} value={key}>{value.label}</option>
            ))}
          </Select>
        </div>

        {error ? (
          <div className="p-5"><Alert tone="error">{error}</Alert></div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16"><Spinner className="h-8 w-8" /></div>
        ) : purchases.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Supplier</th>
                    <th>Date</th>
                    <th>Lines</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((purchase) => (
                    <tr key={purchase.id}>
                      <td>
                        <button type="button" onClick={() => openDetail(purchase)} className="font-semibold text-navy-800 hover:text-navy-500 dark:text-navy-100">
                          {purchase.invoiceNumber || `PO-${purchase.id}`}
                        </button>
                      </td>
                      <td>{purchase.supplierName || 'Unassigned'}</td>
                      <td>{formatDate(purchase.purchaseDate)}</td>
                      <td>{purchase.lineCount}</td>
                      <td className="font-semibold">{formatCurrency(purchase.totalAmount)}</td>
                      <td>
                        <Badge tone={PURCHASE_STATUS[purchase.status]?.tone}>{PURCHASE_STATUS[purchase.status]?.label}</Badge>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-2">
                          {purchase.status === 'pending' && (
                            <Button size="sm" variant="subtle" onClick={() => changeStatus(purchase, 'received')}>Receive</Button>
                          )}
                          {purchase.status !== 'received' && (
                            <button
                              type="button"
                              onClick={() => setConfirm(purchase)}
                              className="rounded-lg p-2 text-navy-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                              aria-label="Delete purchase"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={meta.page} totalPages={meta.totalPages} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        ) : (
          <EmptyState icon={ShoppingCart} title="No purchases yet" description="Record a supplier delivery to build your procurement history." action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New purchase</Button>} />
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="New purchase"
        description="Add the delivered items. Choose 'received' to add them to stock immediately."
        size="xl"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={submit} loading={saving}>Record purchase · {formatCurrency(estimatedTotal)}</Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label="Supplier">
              <Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
                <option value="">Unassigned</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                ))}
              </Select>
            </FormField>
            <FormField label="Invoice number">
              <Input value={form.invoiceNumber} onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })} />
            </FormField>
            <FormField label="Purchase date" required>
              <Input type="date" value={form.purchaseDate} onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })} />
            </FormField>
            <FormField label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="received">Received (add to stock)</option>
                <option value="pending">Pending</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </FormField>
          </div>

          <div className="rounded-xl border border-navy-100 dark:border-navy-800">
            <div className="flex items-center justify-between border-b border-navy-100 px-4 py-2.5 dark:border-navy-800">
              <p className="text-sm font-semibold text-navy-800 dark:text-navy-100">Items</p>
              <Button type="button" size="sm" variant="outline" onClick={addLine}><Plus className="h-3.5 w-3.5" /> Add line</Button>
            </div>
            <div className="space-y-3 p-4">
              {form.lines.map((line, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[1.6fr_0.8fr_0.9fr_1fr_auto]">
                  <Select value={line.itemId} onChange={(e) => updateLine(index, 'itemId', e.target.value)}>
                    <option value="">Select item</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>{item.name}</option>
                    ))}
                  </Select>
                  <Input type="number" min="0" step="0.001" placeholder="Qty" value={line.quantity} onChange={(e) => updateLine(index, 'quantity', e.target.value)} />
                  <Input type="number" min="0" step="1" placeholder="Unit cost" value={line.unitCost} onChange={(e) => updateLine(index, 'unitCost', e.target.value)} />
                  <Input type="date" value={line.expiryDate} onChange={(e) => updateLine(index, 'expiryDate', e.target.value)} aria-label="Expiry" />
                  <button
                    type="button"
                    onClick={() => removeLine(index)}
                    disabled={form.lines.length === 1}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy-200 text-navy-400 transition hover:border-red-200 hover:text-red-600 disabled:opacity-40 dark:border-navy-700"
                    aria-label="Remove line"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <FormField label="Notes">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.purchase ? (detail.purchase.invoice_number || `PO-${detail.purchase.id}`) : 'Purchase'}
        size="lg"
      >
        {detailLoading || detail?.loading ? (
          <div className="flex items-center justify-center py-12"><Spinner className="h-8 w-8" /></div>
        ) : detail?.purchase ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Supplier', value: detail.purchase.supplier_name || 'Unassigned' },
                { label: 'Date', value: formatDate(detail.purchase.purchase_date) },
                { label: 'Status', value: detail.purchase.status },
                { label: 'Total', value: formatCurrency(detail.purchase.total_amount) },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-navy-50 p-3 dark:bg-navy-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{stat.label}</p>
                  <p className="mt-1 text-sm font-bold capitalize text-navy-900 dark:text-white">{stat.value}</p>
                </div>
              ))}
            </div>
            <div className="overflow-x-auto rounded-xl border border-navy-100 dark:border-navy-800">
              <table className="data-table min-w-[480px]">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Quantity</th>
                    <th>Unit cost</th>
                    <th>Line total</th>
                    <th>Expiry</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((line) => (
                    <tr key={line.id}>
                      <td className="font-semibold">{line.item_name}</td>
                      <td>{formatNumber(line.quantity)} {line.unit}</td>
                      <td>{formatCurrency(line.unit_cost)}</td>
                      <td>{formatCurrency(line.line_total)}</td>
                      <td>{line.expiry_date ? formatDate(line.expiry_date) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        title="Delete purchase"
        description={`Delete purchase "${confirm?.invoiceNumber || `PO-${confirm?.id}`}"? This cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
