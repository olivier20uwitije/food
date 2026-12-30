import { useCallback, useEffect, useState } from 'react';
import { Mail, Pencil, Phone, Plus, Trash2, Truck } from 'lucide-react';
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
  Spinner,
  Textarea,
} from '../../components/ui';
import { formatCurrency } from '../../utils/format';

const EMPTY_FORM = { name: '', contactPerson: '', phone: '', email: '', address: '', category: '', notes: '', active: true };

export default function StockSuppliers() {
  const { toast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/stock/suppliers', { params: { search, page, limit: 12 } });
      const payload = response.data.data;
      setSuppliers(payload.items);
      setMeta({ page: payload.page, totalPages: payload.totalPages });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load suppliers.'));
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => {
    load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(supplier) {
    setEditing(supplier);
    setForm({
      name: supplier.name,
      contactPerson: supplier.contactPerson || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      category: supplier.category || '',
      notes: supplier.notes || '',
      active: supplier.active,
    });
    setFieldErrors({});
    setFormOpen(true);
  }

  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      if (editing) {
        await api.patch(`/stock/suppliers/${editing.id}`, form);
        toast('Supplier updated.');
      } else {
        await api.post('/stock/suppliers', form);
        toast('Supplier created.');
      }
      setFormOpen(false);
      load();
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      toast(getErrorMessage(requestError, 'Could not save the supplier.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await api.delete(`/stock/suppliers/${confirm.id}`);
      toast('Supplier deleted.');
      setConfirm(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not delete the supplier.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Procurement"
        title="Suppliers"
        description="Vendors that deliver ingredients and supplies to the restaurant."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New supplier
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="border-b border-navy-50 p-4 dark:border-navy-800">
          <SearchInput
            value={search}
            onChange={(value) => { setSearch(value); setPage(1); }}
            placeholder="Search name, contact, phone or email"
            className="w-full sm:w-80"
          />
        </div>

        {error ? (
          <div className="p-5"><Alert tone="error">{error}</Alert></div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16"><Spinner className="h-8 w-8" /></div>
        ) : suppliers.length ? (
          <>
            <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
              {suppliers.map((supplier) => (
                <div key={supplier.id} className="rounded-2xl border border-navy-100 p-4 dark:border-navy-800">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">{supplier.name}</p>
                      <p className="truncate text-xs text-navy-400 dark:text-navy-500">{supplier.contactPerson || 'No contact person'}</p>
                    </div>
                    <Badge tone={supplier.active ? 'success' : 'neutral'}>{supplier.active ? 'Active' : 'Inactive'}</Badge>
                  </div>
                  <div className="mt-3 space-y-1.5 text-xs text-navy-500 dark:text-navy-400">
                    {supplier.phone && (
                      <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5" /> {supplier.phone}</p>
                    )}
                    {supplier.email && (
                      <p className="flex items-center gap-2 truncate"><Mail className="h-3.5 w-3.5" /> {supplier.email}</p>
                    )}
                    {supplier.category && <p className="text-navy-400 dark:text-navy-500">{supplier.category}</p>}
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 border-t border-navy-50 pt-3 text-center dark:border-navy-800">
                    <div>
                      <p className="text-sm font-bold text-navy-900 dark:text-white">{supplier.itemCount}</p>
                      <p className="text-[10px] uppercase tracking-wide text-navy-400 dark:text-navy-500">Items</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-navy-900 dark:text-white">{supplier.purchaseCount}</p>
                      <p className="text-[10px] uppercase tracking-wide text-navy-400 dark:text-navy-500">Purchases</p>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-navy-900 dark:text-white">{formatCurrency(supplier.totalSpend)}</p>
                      <p className="text-[10px] uppercase tracking-wide text-navy-400 dark:text-navy-500">Spend</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-1">
                    <button type="button" onClick={() => openEdit(supplier)} className="rounded-lg p-2 text-navy-400 transition hover:bg-navy-50 hover:text-navy-800 dark:hover:bg-navy-800 dark:hover:text-white" aria-label="Edit supplier">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => setConfirm(supplier)} className="rounded-lg p-2 text-navy-400 transition hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400" aria-label="Delete supplier">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <Pagination page={meta.page} totalPages={meta.totalPages} onChange={setPage} />
          </>
        ) : (
          <EmptyState icon={Truck} title="No suppliers" description="Add suppliers to link them to stock items and purchases." action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New supplier</Button>} />
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit supplier' : 'New supplier'}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={submit} loading={saving}>{editing ? 'Save changes' : 'Create supplier'}</Button>
          </>
        }
      >
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Supplier name" required error={fieldErrors.name} className="sm:col-span-2">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} invalid={Boolean(fieldErrors.name)} />
          </FormField>
          <FormField label="Contact person" error={fieldErrors.contactPerson}>
            <Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
          </FormField>
          <FormField label="Phone" error={fieldErrors.phone}>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </FormField>
          <FormField label="Email" error={fieldErrors.email}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} invalid={Boolean(fieldErrors.email)} />
          </FormField>
          <FormField label="Category">
            <Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Fresh Produce" />
          </FormField>
          <FormField label="Address" className="sm:col-span-2">
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </FormField>
          <FormField label="Notes" className="sm:col-span-2">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </FormField>
          <label className="flex items-center gap-2 text-sm text-navy-700 dark:text-navy-300 sm:col-span-2">
            <input type="checkbox" className="h-4 w-4 rounded border-navy-300 accent-navy-900" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Active supplier
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        title="Delete supplier"
        description={`Delete "${confirm?.name}"? Stock items and purchases will keep their records but lose the supplier link.`}
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
}
