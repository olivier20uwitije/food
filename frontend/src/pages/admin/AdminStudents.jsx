import { useEffect, useState } from 'react';
import { CheckCircle2, Mail, Pencil, Phone, Search, UserCheck, UserPlus, UserX, Users, XCircle } from 'lucide-react';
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
  studentNumber: '',
  program: '',
  department: '',
  yearOfStudy: '1',
  status: 'active',
  password: '',
};

export default function AdminStudents() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [status, setStatus] = useState('');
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
      if (status) params.status = status;
      const response = await api.get('/admin/students', { params });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load students.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, querySearch, status]);

  function openCreate() {
    setForm(emptyForm);
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'create' });
  }

  function openEdit(student) {
    setForm({
      fullName: student.fullName,
      email: student.email,
      phone: student.phone || '',
      studentNumber: student.studentNumber,
      program: student.program,
      department: student.department || '',
      yearOfStudy: String(student.yearOfStudy || 1),
      status: student.status,
      password: '',
    });
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'edit', student });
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
      if (modal.mode === 'create') {
        await api.post('/admin/students', {
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || undefined,
          studentNumber: form.studentNumber,
          program: form.program,
          department: form.department || undefined,
          yearOfStudy: Number(form.yearOfStudy),
          status: form.status,
          password: form.password,
        });
        toast('Student account created.');
      } else {
        const studentId = modal.student.id;
        await api.patch(`/admin/students/${studentId}`, {
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || '',
          studentNumber: form.studentNumber,
          program: form.program,
          department: form.department || '',
          yearOfStudy: Number(form.yearOfStudy),
          status: form.status,
        });
        if (form.password) {
          await api.post(`/admin/students/${studentId}/reset-password`, { newPassword: form.password });
        }
        toast(form.password ? 'Student updated and password reset.' : 'Student updated.');
      }
      setModal(null);
      load();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not save the student.'));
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
      await api.patch(`/admin/students/${confirmTarget.id}`, { status: nextStatus });
      toast(`Student ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`);
      setConfirmTarget(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not update the student status.'), 'error');
    } finally {
      setStatusSaving(false);
    }
  }

  const title = modal?.mode === 'edit' ? 'Edit student' : 'Add student';

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Student management"
        title="Students"
        description="Create student accounts, review meal plans and manage account access."
        actions={
          <>
            <Badge tone="neutral">{data.pagination.total} students</Badge>
            <Button onClick={openCreate}>
              <UserPlus className="h-4 w-4" /> Add student
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr_auto]">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, email, student number or phone" />
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by account status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </Select>
          <Button
            variant="outline"
            onClick={() => {
              setSearch('');
              setQuerySearch('');
              setStatus('');
              setPage(1);
            }}
          >
            Reset
          </Button>
        </div>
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
                    <th scope="col">Student</th>
                    <th scope="col">Academic details</th>
                    <th scope="col">Meal plan</th>
                    <th scope="col">Today</th>
                    <th scope="col">Account</th>
                    <th scope="col" className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-100 text-[10px] font-bold text-navy-700">
                            {student.fullName
                              .split(' ')
                              .slice(0, 2)
                              .map((part) => part[0])
                              .join('')}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-navy-800">{student.fullName}</p>
                            <p className="mt-0.5 flex items-center gap-1 text-[11px] text-navy-400">
                              <Mail className="h-3 w-3" /> {student.email}
                            </p>
                            {student.phone && (
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-navy-400">
                                <Phone className="h-3 w-3" /> {student.phone}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <p className="text-xs font-semibold text-navy-700">{student.studentNumber}</p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{student.program}</p>
                        <p className="text-[11px] text-navy-400">
                          Year {student.yearOfStudy || '—'} · {student.department || 'No department'}
                        </p>
                      </td>
                      <td>
                        {student.subscription ? (
                          <div>
                            <p className="text-xs font-semibold text-navy-700">{student.subscription.packageName}</p>
                            <p className="mt-0.5 text-[11px] text-navy-400">
                              Ends {formatDate(student.subscription.endDate)}
                            </p>
                            <Badge tone={student.subscription.active ? 'success' : 'warning'} className="mt-1">
                              {student.subscription.active ? 'Active' : 'Not active today'}
                            </Badge>
                          </div>
                        ) : (
                          <Badge tone="neutral">No plan</Badge>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-col gap-1">
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              student.todayMeals.includes('lunch') ? 'text-emerald-600' : 'text-navy-300'
                            }`}
                          >
                            {student.todayMeals.includes('lunch') ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            Lunch
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              student.todayMeals.includes('dinner') ? 'text-emerald-600' : 'text-navy-300'
                            }`}
                          >
                            {student.todayMeals.includes('dinner') ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                            Dinner
                          </span>
                        </div>
                      </td>
                      <td>
                        <Badge tone={student.status === 'active' ? 'success' : 'danger'}>
                          {titleCase(student.status)}
                        </Badge>
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(student)}
                            aria-label={`Edit ${student.fullName}`}
                            title="Edit student"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setConfirmTarget(student)}
                            aria-label={`${student.status === 'active' ? 'Deactivate' : 'Activate'} ${student.fullName}`}
                            title={student.status === 'active' ? 'Deactivate student' : 'Activate student'}
                            className={student.status === 'active' ? 'text-red-500 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}
                          >
                            {student.status === 'active' ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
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
            icon={Users}
            title="No students found"
            description="Try a different search or add a new student account."
            action={
              <Button onClick={openCreate}>
                <UserPlus className="h-4 w-4" /> Add student
              </Button>
            }
          />
        )}
      </Card>

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={title}
        description={
          modal?.mode === 'edit'
            ? 'Update the student record. Leave the password blank to keep the current password.'
            : 'Create a student account with an initial password.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              {modal?.mode === 'edit' ? 'Save changes' : 'Create student'}
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="studentName" error={formErrors.fullName} required className="sm:col-span-2">
              <Input
                id="studentName"
                value={form.fullName}
                onChange={(event) => update('fullName', event.target.value)}
                invalid={Boolean(formErrors.fullName)}
                required
              />
            </FormField>
            <FormField label="Email" htmlFor="studentEmail" error={formErrors.email} required>
              <Input
                id="studentEmail"
                type="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                invalid={Boolean(formErrors.email)}
                required
              />
            </FormField>
            <FormField label="Phone" htmlFor="studentPhone" error={formErrors.phone}>
              <Input
                id="studentPhone"
                value={form.phone}
                onChange={(event) => update('phone', event.target.value)}
                invalid={Boolean(formErrors.phone)}
              />
            </FormField>
            <FormField label="Student number" htmlFor="studentNumber" error={formErrors.studentNumber} required>
              <Input
                id="studentNumber"
                value={form.studentNumber}
                onChange={(event) => update('studentNumber', event.target.value)}
                invalid={Boolean(formErrors.studentNumber)}
                required
              />
            </FormField>
            <FormField label="Year of study" htmlFor="studentYear" error={formErrors.yearOfStudy} required>
              <Select
                id="studentYear"
                value={form.yearOfStudy}
                onChange={(event) => update('yearOfStudy', event.target.value)}
              >
                {[1, 2, 3, 4, 5, 6].map((year) => (
                  <option key={year} value={year}>
                    Year {year}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Programme" htmlFor="studentProgram" error={formErrors.program} required>
              <Input
                id="studentProgram"
                value={form.program}
                onChange={(event) => update('program', event.target.value)}
                invalid={Boolean(formErrors.program)}
                required
              />
            </FormField>
            <FormField label="Department / School" htmlFor="studentDepartment" error={formErrors.department}>
              <Input
                id="studentDepartment"
                value={form.department}
                onChange={(event) => update('department', event.target.value)}
                invalid={Boolean(formErrors.department)}
              />
            </FormField>
            <FormField label="Account status" htmlFor="studentStatus" error={formErrors.status}>
              <Select
                id="studentStatus"
                value={form.status}
                onChange={(event) => update('status', event.target.value)}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </Select>
            </FormField>
            <FormField
              label={modal?.mode === 'edit' ? 'Reset password (optional)' : 'Initial password'}
              htmlFor="studentPassword"
              error={formErrors.password || formErrors.newPassword}
              hint="At least 8 characters, including a letter and a number."
              required={modal?.mode !== 'edit'}
            >
              <Input
                id="studentPassword"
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
        title={confirmTarget?.status === 'active' ? 'Deactivate student?' : 'Activate student?'}
        description={
          confirmTarget?.status === 'active'
            ? `${confirmTarget?.fullName} will not be able to sign in or verify meals until the account is activated again.`
            : `${confirmTarget?.fullName} will regain access to the student portal and meal card.`
        }
        confirmLabel={confirmTarget?.status === 'active' ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
