import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, UserCog } from 'lucide-react';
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
  Spinner,
} from '../../components/ui';
import { formatDate } from '../../utils/format';

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  staffNumber: '',
  restaurantName: 'Main Campus Restaurant',
  position: 'Stock Manager',
  password: '',
  status: 'active',
};

export default function AdminStockManagers() {
  const { toast } = useToast();
  const [managers, setManagers] = useState([]);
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

  const [resetTarget, setResetTarget] = useState(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/admin/stock-managers', { params: { search, page, limit: 10 } });
      const payload = response.data.data;
      setManagers(payload.items);
      setMeta({ page: payload.page, totalPages: payload.totalPages });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load stock managers.'));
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

  function openEdit(manager) {
    setEditing(manager);
    setForm({
      fullName: manager.fullName,
      email: manager.email,
      phone: manager.phone || '',
      staffNumber: manager.staffNumber || '',
      restaurantName: manager.restaurantName || '',
      position: manager.position || '',
      status: manager.status,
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
        const { password, ...payload } = form;
        await api.patch(`/admin/stock-managers/${editing.id}`, payload);
        toast('Stock manager updated.');
      } else {
        await api.post('/admin/stock-managers', form);
        toast('Stock manager account created.');
      }
      setFormOpen(false);
      load();
    } catch (requestError) {
      setFieldErrors(getFieldErrors(requestError));
      toast(getErrorMessage(requestError, 'Could not save the account.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function submitReset(event) {
    event.preventDefault();
    setResetting(true);
    try {
      await api.post(`/admin/stock-managers/${resetTarget.id}/reset-password`, { newPassword: resetPassword });
      toast('Password reset successfully.');
      setResetTarget(null);
      setResetPassword('');
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not reset the password.'), 'error');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Administration"
        title="Stock managers"
        description="Accounts with access to the restaurant stock management module."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> New stock manager
          </Button>
        }
      />

      <Card className="overflow-hidden">
        <div className="border-b border-navy-50 p-4 dark:border-navy-800">
          <SearchInput
            value={search}
            onChange={(value) => { setSearch(value); setPage(1); }}
            placeholder="Search name, email or staff number"
            className="w-full sm:w-80"
          />
        </div>

        {error ? (
          <div className="p-5"><Alert tone="error">{error}</Alert></div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16"><Spinner className="h-8 w-8" /></div>
        ) : managers.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Staff no.</th>
                    <th>Restaurant</th>
                    <th>Contact</th>
                    <th>Status</th>
                    <th>Joined</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {managers.map((manager) => (
                    <tr key={manager.id}>
                      <td>
                        <p className="font-semibold text-navy-800 dark:text-navy-100">{manager.fullName}</p>
                        <p className="text-[11px] text-navy-400 dark:text-navy-500">{manager.position || 'Stock Manager'}</p>
                      </td>
                      <td>{manager.staffNumber}</td>
                      <td>{manager.restaurantName || '—'}</td>
                      <td>
                        <p className="text-xs">{manager.email}</p>
                        <p className="text-[11px] text-navy-400 dark:text-navy-500">{manager.phone || '—'}</p>
                      </td>
                      <td><Badge tone={manager.status === 'active' ? 'success' : 'neutral'}>{manager.status}</Badge></td>
                      <td>{formatDate(manager.createdAt)}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => openEdit(manager)} className="rounded-lg p-2 text-navy-400 transition hover:bg-navy-50 hover:text-navy-800 dark:hover:bg-navy-800 dark:hover:text-white" aria-label="Edit manager">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => { setResetTarget(manager); setResetPassword(''); }} className="rounded-lg p-2 text-navy-400 transition hover:bg-navy-50 hover:text-navy-800 dark:hover:bg-navy-800 dark:hover:text-white" aria-label="Reset password">
                            <KeyRound className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={meta.page} totalPages={meta.totalPages} onChange={setPage} />
          </>
        ) : (
          <EmptyState icon={UserCog} title="No stock managers" description="Create an account to give a staff member access to stock management." action={<Button onClick={openCreate}><Plus className="h-4 w-4" /> New stock manager</Button>} />
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit stock manager' : 'New stock manager'}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={submit} loading={saving}>{editing ? 'Save changes' : 'Create account'}</Button>
          </>
        }
      >
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <FormField label="Full name" required error={fieldErrors.fullName}>
            <Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} invalid={Boolean(fieldErrors.fullName)} />
          </FormField>
          <FormField label="Email" required error={fieldErrors.email}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} invalid={Boolean(fieldErrors.email)} />
          </FormField>
          <FormField label="Phone" error={fieldErrors.phone}>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </FormField>
          <FormField label="Staff number" required error={fieldErrors.staffNumber}>
            <Input value={form.staffNumber} onChange={(e) => setForm({ ...form, staffNumber: e.target.value })} invalid={Boolean(fieldErrors.staffNumber)} />
          </FormField>
          <FormField label="Restaurant" required error={fieldErrors.restaurantName}>
            <Input value={form.restaurantName} onChange={(e) => setForm({ ...form, restaurantName: e.target.value })} invalid={Boolean(fieldErrors.restaurantName)} />
          </FormField>
          <FormField label="Position">
            <Input value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
          </FormField>
          {!editing && (
            <FormField label="Temporary password" required error={fieldErrors.password} className="sm:col-span-2">
              <Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} invalid={Boolean(fieldErrors.password)} placeholder="Min 8 chars with upper, lower & number" />
            </FormField>
          )}
          {editing && (
            <FormField label="Status" className="sm:col-span-2">
              <select className="field-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </FormField>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset password"
        description={resetTarget ? `Set a new password for ${resetTarget.fullName}.` : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setResetTarget(null)} disabled={resetting}>Cancel</Button>
            <Button onClick={submitReset} loading={resetting}>Reset password</Button>
          </>
        }
      >
        <form onSubmit={submitReset} noValidate>
          <FormField label="New password" required>
            <Input type="text" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} placeholder="Min 8 chars with upper, lower & number" />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
