import { useCallback, useEffect, useState } from 'react';
import { Boxes, Pencil, Plus, Trash2 } from 'lucide-react';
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
import { ITEM_STATUS, UNITS, movementMeta } from './stockUtils';

const EMPTY_FORM = {
  name: '',
  sku: '',
  categoryId: '',
  supplierId: '',
  unit: 'kg',
  quantity: 0,
  reorderLevel: 0,
  unitCost: 0,
  location: '',
  expiryDate: '',
  notes: '',
  active: true,
};

function statusTone(status) {
  return ITEM_STATUS[status]?.tone || 'neutral';
}

export default function StockItems() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ search: '', status: '', categoryId: '', sort: 'name', page: 1 });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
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
      const response = await api.get('/stock/items', { params: { ...filters, limit: 12 } });
      const payload = response.data.data;
      setItems(payload.items);
      setMeta({ page: payload.page, totalPages: payload.totalPages, total: payload.total });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load stock items.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get('/stock/categories').then((r) => setCategories(r.data.data)).catch(() => {});
    api.get('/stock/suppliers', { params: { limit: 100 } }).then((r) => setSuppliers(r.data.data.items)).catch(() => {});
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(item) {
    setEditing(item);
    setForm({
      name: item.name,
      sku: item.sku,
      categoryId: item.categoryId || '',
      supplierId: item.supplierId || '',
      unit: item.unit,
      quantity: item.quantity,
      reorderLevel: item.reorderLevel,
      unitCost: item.unitCost,
      location: item.location || '',
      expiryDate: item.expiryDate || '',
      notes: item.notes || '',
      active: item.active,
    });
    setFieldErrors({});
    setFormOpen(true);
  }

  async function openDetail(item) {
    setDetail({ loading: true, item });
    setDetailLoading(true);
    try {
      const response = await api.get(`/stock/items/${item.id}`);
      setDetail({ ...response.data.data, loading: false });
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not load item details.'), 'error');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    const payload = {
      ...form,
      categoryId: form.categoryId || null,
      supplierId: form.supplierId || null,
      quantity: Number(form.quantity),
      reorderLevel: Number(form.reorderLevel),
      unitCost: Number(form.unitCost),
      expiryDate: form.expiryDate || null,
    };
    try {
      if (editing) {
        await api.patch(`/stock/items/${editing.id}`, payload);
        toast('Stock item updated.');
      } else {
        await api.post('/stock/items', payload);
        toast('Stock item created.');
      }
      setFormOpen(false);
      load();
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      toast(getErrorMessage(requestError, 'Could not save the stock item.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await api.delete(`/stock/items/${confirm.id}`);
      toast('Stock item deleted.');
      setConfirm(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not delete the stock item.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Inventory"
        title="Stock items"
        description="Every ingredient and supply tracked by the restaurant, with live quantities and valuation."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New item
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-navy-50 p-4 dark:border-navy-800">
          <SearchInput
            value={filters.search}
            onChange={(value) => setFilters((f) => ({ ...f, search: value, page: 1 }))}
            placeholder="Search name, SKU or location"
            className="w-full sm:w-72"
          />
          <Select
            value={filters.status}
            onChange={(event) => setFilters((f) => ({ ...f, status: event.target.value, page: 1 }))}
            className="w-full sm:w-44"
          >
            <option value="">All statuses</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="expiring">Expiring soon</option>
            <option value="expired">Expired</option>
          </Select>
          <Select
            value={filters.categoryId}
            onChange={(event) => setFilters((f) => ({ ...f, categoryId: event.target.value, page: 1 }))}
            className="w-full sm:w-48"
          >
            <option value="">All categories</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
          <Select
            value={filters.sort}
            onChange={(event) => setFilters((f) => ({ ...f, sort: event.target.value, page: 1 }))}
            className="w-full sm:w-44"
          >
            <option value="name">Sort: Name</option>
            <option value="quantity">Sort: Quantity</option>
            <option value="value">Sort: Value</option>
            <option value="expiry">Sort: Expiry</option>
          </Select>
        </div>

        {error ? (
          <div className="p-5">
            <Alert tone="error">{error}</Alert>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16">
            <Spinner className="h-8 w-8" />
          </div>
        ) : items.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Category</th>
                    <th>Quantity</th>
                    <th>Reorder</th>
                    <th>Unit cost</th>
                    <th>Value</th>
                    <th>Expiry</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => openDetail(item)}
                          className="text-left font-semibold text-navy-800 hover:text-navy-500 dark:text-navy-100"
                        >
                          {item.name}
                        </button>
                        <p className="text-[11px] text-navy-400 dark:text-navy-500">{item.sku} · {item.location || '—'}</p>
                      </td>
                      <td>{item.categoryName || '—'}</td>
                      <td className="font-semibold">
                        {formatNumber(item.quantity)} {item.unit}
                      </td>
                      <td>{formatNumber(item.reorderLevel)} {item.unit}</td>
                      <td>{formatCurrency(item.unitCost)}</td>
                      <td className="font-semibold">{formatCurrency(item.value)}</td>
                      <td>{item.expiryDate ? formatDate(item.expiryDate) : '—'}</td>
                      <td>
                        <Badge tone={statusTone(item.status)}>{ITEM_STATUS[item.status]?.label || item.status}</Badge>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded-lg p-2 text-navy-400 transition hover:bg-navy-50 hover:text-navy-800 dark:hover:bg-navy-800 dark:hover:text-white"
                            aria-label="Edit item"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirm(item)}
                            className="rounded-lg p-2 text-navy-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                            aria-label="Delete item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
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
          <EmptyState
            icon={Boxes}
            title="No stock items"
            description="Add your first ingredient or supply to start tracking inventory."
            action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New item</Button>}
          />
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit stock item' : 'New stock item'}
        description="Quantities are managed through stock movements; opening quantity is recorded once."
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} loading={saving}>
              {editing ? 'Save changes' : 'Create item'}
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Item name" required error={fieldErrors.name}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} invalid={Boolean(fieldErrors.name)} />
          </FormField>
          <FormField label="SKU / code" required error={fieldErrors.sku}>
            <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} invalid={Boolean(fieldErrors.sku)} />
          </FormField>
          <FormField label="Category">
            <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Uncategorised</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Supplier">
            <Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
              <option value="">Unassigned</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Unit" required error={fieldErrors.unit}>
            <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              {UNITS.map((unit) => (
                <option key={unit} value={unit}>{unit}</option>
              ))}
            </Select>
          </FormField>
          <FormField label="Unit cost (RWF)" error={fieldErrors.unitCost}>
            <Input type="number" min="0" step="1" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} />
          </FormField>
          {!editing && (
            <FormField label="Opening quantity" error={fieldErrors.quantity}>
              <Input type="number" min="0" step="0.001" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </FormField>
          )}
          <FormField label="Reorder level" error={fieldErrors.reorderLevel}>
            <Input type="number" min="0" step="0.001" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} />
          </FormField>
          <FormField label="Storage location">
            <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          </FormField>
          <FormField label="Expiry date">
            <Input type="date" value={form.expiryDate || ''} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
          </FormField>
          <FormField label="Notes" className="sm:col-span-2">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          {editing && (
            <label className="flex items-center gap-2 text-sm text-navy-700 dark:text-navy-300 sm:col-span-2">
              <input type="checkbox" className="h-4 w-4 rounded border-navy-300 accent-navy-900" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
              Active (included in valuation and alerts)
            </label>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.item?.name || 'Stock item'}
        description={detail?.item ? `${detail.item.sku} · ${detail.item.unit}` : ''}
        size="lg"
      >
        {detailLoading || detail?.loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner className="h-8 w-8" />
          </div>
        ) : detail?.item ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'On hand', value: `${formatNumber(detail.item.quantity)} ${detail.item.unit}` },
                { label: 'Value', value: formatCurrency(detail.item.value) },
                { label: 'Reorder at', value: `${formatNumber(detail.item.reorderLevel)} ${detail.item.unit}` },
                { label: 'Expiry', value: detail.item.expiryDate ? formatDate(detail.item.expiryDate) : '—' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-navy-50 p-3 dark:bg-navy-800">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{stat.label}</p>
                  <p className="mt-1 text-sm font-bold text-navy-900 dark:text-white">{stat.value}</p>
                </div>
              ))}
            </div>

            {detail.consumptionRules?.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-semibold text-navy-800 dark:text-navy-100">Auto-consumption rules</p>
                <div className="flex flex-wrap gap-2">
                  {detail.consumptionRules.map((rule) => (
                    <Badge key={rule.id} tone={rule.active ? 'gold' : 'neutral'}>
                      {rule.meal_type} · {formatNumber(rule.quantity)} {detail.item.unit}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div>
              <p className="mb-2 text-sm font-semibold text-navy-800 dark:text-navy-100">Recent movements</p>
              {detail.movements?.length ? (
                <div className="overflow-x-auto rounded-xl border border-navy-100 dark:border-navy-800">
                  <table className="data-table min-w-[480px]">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Qty</th>
                        <th>Balance</th>
                        <th>Reference</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.movements.map((movement) => {
                        const meta = movementMeta(movement.movement_type);
                        return (
                          <tr key={movement.id}>
                            <td>{formatDate(movement.created_at)}</td>
                            <td><Badge tone={meta.tone}>{meta.label}</Badge></td>
                            <td>{formatNumber(movement.quantity)}</td>
                            <td>{formatNumber(movement.balance_after)}</td>
                            <td>{movement.reference || movement.reason || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-navy-400 dark:text-navy-500">No movements recorded yet.</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        title="Delete stock item"
        description={`Delete "${confirm?.name}"? This removes the item and its movement history cannot be undone.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
