import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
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
import { formatDate, formatNumber, formatTime } from '../../utils/format';
import { MOVEMENT_TYPES, movementMeta } from './stockUtils';

const EMPTY_FORM = {
  itemId: '',
  movementType: 'in',
  quantity: '',
  unitCost: '',
  expiryDate: '',
  reference: '',
  reason: '',
};

export default function StockMovements() {
  const { toast } = useToast();
  const [movements, setMovements] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1 });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ search: '', type: '', itemId: '', from: '', to: '', page: 1 });

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/stock/movements', { params: { ...filters, limit: 15 } });
      const payload = response.data.data;
      setMovements(payload.items);
      setMeta({ page: payload.page, totalPages: payload.totalPages });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load stock movements.'));
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get('/stock/items', { params: { limit: 100 } }).then((r) => setItems(r.data.data.items)).catch(() => {});
  }, []);

  const selectedItem = items.find((item) => String(item.id) === String(form.itemId));

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    const payload = {
      itemId: Number(form.itemId),
      movementType: form.movementType,
      quantity: Number(form.quantity),
      unitCost: form.unitCost === '' ? undefined : Number(form.unitCost),
      expiryDate: form.expiryDate || undefined,
      reference: form.reference || undefined,
      reason: form.reason || undefined,
    };
    try {
      await api.post('/stock/movements', payload);
      toast('Stock movement recorded.');
      setFormOpen(false);
      setForm(EMPTY_FORM);
      load();
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      toast(getErrorMessage(requestError, 'Could not record the movement.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  const isAdjustment = form.movementType === 'adjustment';

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Inventory"
        title="Stock movements"
        description="Every stock in, stock out, adjustment, waste and automatic consumption entry."
        actions={
          <Button onClick={() => { setForm(EMPTY_FORM); setFieldErrors({}); setFormOpen(true); }}>
            <Plus className="h-4 w-4" /> Record movement
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-navy-50 p-4 dark:border-navy-800">
          <SearchInput
            value={filters.search}
            onChange={(value) => setFilters((f) => ({ ...f, search: value, page: 1 }))}
            placeholder="Search item, reference or reason"
            className="w-full sm:w-64"
          />
          <Select value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value, page: 1 }))} className="w-full sm:w-44">
            <option value="">All types</option>
            {Object.entries(MOVEMENT_TYPES).map(([key, value]) => (
              <option key={key} value={key}>{value.label}</option>
            ))}
          </Select>
          <Select value={filters.itemId} onChange={(e) => setFilters((f) => ({ ...f, itemId: e.target.value, page: 1 }))} className="w-full sm:w-52">
            <option value="">All items</option>
            {items.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </Select>
          <Input type="date" value={filters.from} onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value, page: 1 }))} className="w-full sm:w-40" aria-label="From date" />
          <Input type="date" value={filters.to} onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value, page: 1 }))} className="w-full sm:w-40" aria-label="To date" />
        </div>

        {error ? (
          <div className="p-5"><Alert tone="error">{error}</Alert></div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16"><Spinner className="h-8 w-8" /></div>
        ) : movements.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Item</th>
                    <th>Type</th>
                    <th>Quantity</th>
                    <th>Balance</th>
                    <th>Reference</th>
                    <th>Recorded by</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((movement) => {
                    const meta2 = movementMeta(movement.movement_type);
                    return (
                      <tr key={movement.id}>
                        <td className="whitespace-nowrap">
                          {formatDate(movement.created_at)}
                          <span className="ml-2 text-[11px] text-navy-400 dark:text-navy-500">{formatTime(movement.created_at)}</span>
                        </td>
                        <td className="font-semibold text-navy-800 dark:text-navy-100">{movement.item_name}</td>
                        <td><Badge tone={meta2.tone}>{meta2.label}</Badge></td>
                        <td className="font-semibold">
                          {meta2.sign}{formatNumber(movement.quantity)} {movement.unit}
                        </td>
                        <td>{formatNumber(movement.balance_after)} {movement.unit}</td>
                        <td>{movement.reference || movement.reason || '—'}</td>
                        <td>{movement.user_name || 'System'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={meta.page} totalPages={meta.totalPages} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
          </>
        ) : (
          <EmptyState
            icon={ClipboardList}
            title="No movements found"
            description="Adjust the filters or record a new stock movement."
          />
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Record stock movement"
        description="Stock out and waste reduce the balance; stock in adds to it; adjustment sets an exact count."
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={submit} loading={saving}>Save movement</Button>
          </>
        }
      >
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Stock item" required error={fieldErrors.itemId} className="sm:col-span-2">
            <Select value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })} invalid={Boolean(fieldErrors.itemId)}>
              <option value="">Select an item</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({formatNumber(item.quantity)} {item.unit} on hand)
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Movement type" required>
            <Select value={form.movementType} onChange={(e) => setForm({ ...form, movementType: e.target.value })}>
              {Object.entries(MOVEMENT_TYPES)
                .filter(([key]) => key !== 'consumption')
                .map(([key, value]) => (
                  <option key={key} value={key}>{value.label}</option>
                ))}
            </Select>
          </FormField>
          <FormField
            label={isAdjustment ? 'New counted quantity' : 'Quantity'}
            required
            error={fieldErrors.quantity}
            hint={selectedItem ? `On hand: ${formatNumber(selectedItem.quantity)} ${selectedItem.unit}` : undefined}
          >
            <Input
              type="number"
              min="0"
              step="0.001"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
              invalid={Boolean(fieldErrors.quantity)}
            />
          </FormField>
          {form.movementType === 'in' && (
            <>
              <FormField label="Unit cost (RWF)" error={fieldErrors.unitCost}>
                <Input type="number" min="0" step="1" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} />
              </FormField>
              <FormField label="Expiry date">
                <Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
              </FormField>
            </>
          )}
          <FormField label="Reference">
            <Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="e.g. GRN-001" />
          </FormField>
          <FormField label="Reason / note" className="sm:col-span-2">
            <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
