import { useEffect, useState } from 'react';
import { BriefcaseBusiness, Mail, Pencil, Phone, UserCheck, UserCog, UserPlus, UserX } from 'lucide-react';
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
  PageLoader,
  Pagination,
  SearchInput,
  Select,
} from '../../components/ui';
import { formatDate, titleCase } from '../../utils/format';

const emptyForm = {
  fullName: '',
  email: '',
  phone: '',
  staffNumber: '',
  restaurantName: 'Main Campus Restaurant',
  position: '',
  status: 'active',
  password: '',
};

export default function AdminStaff() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [statusSaving, setStatusSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuerySearch(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 10 };
      if (querySearch) params.search = querySearch;
      const response = await api.get('/admin/staff', { params });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load restaurant staff.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, querySearch]);

  function openCreate() {
    setForm(emptyForm);
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'create' });
  }

  function openEdit(member) {
    setForm({
      fullName: member.fullName,
      email: member.email,
      phone: member.phone || '',
      staffNumber: member.staffNumber,
      restaurantName: member.restaurantName,
      position: member.position || '',
      status: member.status,
      password: '',
    });
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'edit', member });
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function save(event) {
    event.preventDefault();
    setFormError('');
    setFormErrors({});
    setSaving(true);
    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone || undefined,
        staffNumber: form.staffNumber,
        restaurantName: form.restaurantName,
        position: form.position || undefined,
        status: form.status,
      };
      if (modal.mode === 'create') {
        await api.post('/admin/staff', { ...payload, phone: form.phone || undefined, password: form.password });
        toast('Restaurant staff account created.');
      } else {
        await api.patch(`/admin/staff/${modal.member.id}`, { ...payload, phone: form.phone || '' });
        if (form.password) {
          await api.post(`/admin/staff/${modal.member.id}/reset-password`, { newPassword: form.password });
        }
        toast(form.password ? 'Staff member updated and password reset.' : 'Staff member updated.');
      }
      setModal(null);
      load();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not save the staff member.'));
      setFormErrors(getFieldErrors(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus() {
    if (!confirmTarget) return;
    setStatusSaving(true);
    try {
      const nextStatus = confirmTarget.status === 'active' ? 'inactive' : 'active';
      await api.patch(`/admin/staff/${confirmTarget.id}`, { status: nextStatus });
      toast(`Staff member ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`);
      setConfirmTarget(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not update the staff status.'), 'error');
    } finally {
      setStatusSaving(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Restaurant operations"
        title="Restaurant staff"
        description="Manage scanner accounts and restaurant assignments for meal verification."
        actions={
          <>
            <Badge tone="neutral">{data.pagination.total} staff</Badge>
            <Button onClick={openCreate}>
              <UserPlus className="h-4 w-4" /> Add staff
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Search name, email, staff number or restaurant"
        />
      </Card>

      {error && (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      )}

      <Card>
        {loading ? (
          <PageLoader />
        ) : data.items.length ? (
          <>
            <div className="overflow-x-auto scroll-thin">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Staff member</th>
                    <th scope="col">Staff number</th>
                    <th scope="col">Restaurant</th>
                    <th scope="col">Last login</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-100 text-gold-800">
                            <UserCog className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-navy-800">{member.fullName}</p>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-navy-400">
                              <Mail className="h-3 w-3" /> {member.email}
                            </p>
                            {member.phone && (
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-navy-400">
                                <Phone className="h-3 w-3" /> {member.phone}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="text-xs font-semibold text-navy-700">{member.staffNumber}</p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{member.position || 'No position set'}</p>
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 text-xs text-navy-600">
                          <BriefcaseBusiness className="h-3.5 w-3.5 text-navy-400" />
                          {member.restaurantName}
                        </span>
                      </td>
                      <td className="text-[11px] text-navy-400">
                        {member.lastLoginAt ? formatDate(member.lastLoginAt) : 'Never'}
                      </td>
                      <td>
                        <Badge tone={member.status === 'active' ? 'success' : 'danger'}>
                          {titleCase(member.status)}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(member)}
                            aria-label={`Edit ${member.fullName}`}
                            title="Edit staff member"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setConfirmTarget(member)}
                            aria-label={`${member.status === 'active' ? 'Deactivate' : 'Activate'} ${member.fullName}`}
                            title={member.status === 'active' ? 'Deactivate staff member' : 'Activate staff member'}
                            className={member.status === 'active' ? 'text-red-500 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}
                          >
                            {member.status === 'active' ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.pagination.page} totalPages={data.pagination.totalPages} onChange={setPage} />
          </>
        ) : (
          <EmptyState
            icon={UserCog}
            title="No staff members found"
            description="Add a scanner account for restaurant staff."
            action={
              <Button onClick={openCreate}>
                <UserPlus className="h-4 w-4" /> Add staff
              </Button>
            }
          />
        )}
      </Card>

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Edit staff member' : 'Add staff member'}
        description={
          modal?.mode === 'edit'
            ? 'Update the staff profile. Leave the password blank to keep the current password.'
            : 'Create a scanner account for restaurant staff.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              {modal?.mode === 'edit' ? 'Save changes' : 'Create staff account'}
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="staffName" error={formErrors.fullName} required className="sm:col-span-2">
              <Input
                id="staffName"
                value={form.fullName}
                onChange={(event) => update('fullName', event.target.value)}
                invalid={Boolean(formErrors.fullName)}
                required
              />
            </FormField>
            <FormField label="Email" htmlFor="staffEmail" error={formErrors.email} required>
              <Input
                id="staffEmail"
                type="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                invalid={Boolean(formErrors.email)}
                required
              />
            </FormField>
            <FormField label="Phone" htmlFor="staffPhone" error={formErrors.phone}>
              <Input
                id="staffPhone"
                value={form.phone}
                onChange={(event) => update('phone', event.target.value)}
                invalid={Boolean(formErrors.phone)}
              />
            </FormField>
            <FormField label="Staff number" htmlFor="staffNumber" error={formErrors.staffNumber} required>
              <Input
                id="staffNumber"
                value={form.staffNumber}
                onChange={(event) => update('staffNumber', event.target.value)}
                invalid={Boolean(formErrors.staffNumber)}
                required
              />
            </FormField>
            <FormField label="Position" htmlFor="staffPosition" error={formErrors.position}>
              <Input
                id="staffPosition"
                value={form.position}
                onChange={(event) => update('position', event.target.value)}
                placeholder="e.g. Meal verification officer"
                invalid={Boolean(formErrors.position)}
              />
            </FormField>
            <FormField label="Restaurant" htmlFor="restaurantName" error={formErrors.restaurantName} required>
              <Input
                id="restaurantName"
                value={form.restaurantName}
                onChange={(event) => update('restaurantName', event.target.value)}
                invalid={Boolean(formErrors.restaurantName)}
                required
              />
            </FormField>
            <FormField label="Account status" htmlFor="staffStatus" error={formErrors.status}>
              <Select
                id="staffStatus"
                value={form.status}
                onChange={(event) => update('status', event.target.value)}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </FormField>
            <FormField
              label={modal?.mode === 'edit' ? 'Reset password (optional)' : 'Initial password'}
              htmlFor="staffPassword"
              error={formErrors.password || formErrors.newPassword}
              hint="At least 8 characters, including a letter and a number."
              required={modal?.mode !== 'edit'}
              className="sm:col-span-2"
            >
              <Input
                id="staffPassword"
                type="password"
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                invalid={Boolean(formErrors.password || formErrors.newPassword)}
                autoComplete="new-password"
                required={modal?.mode !== 'edit'}
              />
            </FormField>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={toggleStatus}
        loading={statusSaving}
        tone={confirmTarget?.status === 'active' ? 'danger' : 'primary'}
        title={confirmTarget?.status === 'active' ? 'Deactivate staff member?' : 'Activate staff member?'}
        description={
          confirmTarget?.status === 'active'
            ? `${confirmTarget?.fullName} will not be able to scan or verify meal cards until the account is activated again.`
            : `${confirmTarget?.fullName} will regain access to the restaurant scanner.`
        }
        confirmLabel={confirmTarget?.status === 'active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
