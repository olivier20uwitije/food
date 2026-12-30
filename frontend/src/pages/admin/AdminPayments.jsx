import { useEffect, useState } from 'react';
import { BadgeCheck, CreditCard, Plus, ReceiptText, Wallet } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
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
import { formatCurrency, formatDateTime, titleCase } from '../../utils/format';

const emptyForm = {
  studentId: '',
  packageId: '',
  amount: '',
  method: 'mobile_money',
  reference: '',
  status: 'completed',
  activateSubscription: true,
};

const STATUS_TONES = {
  completed: 'success',
  pending: 'warning',
  failed: 'danger',
  refunded: 'info',
};

const METHOD_LABELS = {
  mobile_money: 'Mobile money',
  bank: 'Bank transfer',
  cash: 'Cash',
};

export default function AdminPayments() {
  const { toast } = useToast();
  const [data, setData] = useState({ items: [], pagination: { page: 1, totalPages: 1, total: 0 } });
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [students, setStudents] = useState([]);
  const [packages, setPackages] = useState([]);
  const [optionsLoading, setOptionsLoading] = useState(false);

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
      const params = { page, limit: 12 };
      if (querySearch) params.search = querySearch;
      if (status) params.status = status;
      const response = await api.get('/admin/payments', { params });
      setData(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load payments.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [page, querySearch, status]);

  async function openCreate() {
    setForm(emptyForm);
    setFormErrors({});
    setFormError('');
    setModalOpen(true);
    setOptionsLoading(true);
    try {
      const [studentResponse, packageResponse] = await Promise.all([
        api.get('/admin/students', { params: { limit: 100, status: 'active' } }),
        api.get('/admin/packages'),
      ]);
      setStudents(studentResponse.data.data.items);
      setPackages(packageResponse.data.data.filter((pkg) => pkg.active));
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not load students and packages.'));
    } finally {
      setOptionsLoading(false);
    }
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  }

  function selectPackage(packageId) {
    const selected = packages.find((pkg) => String(pkg.id) === packageId);
    setForm((current) => ({
      ...current,
      packageId,
      amount: selected ? String(selected.price) : current.amount,
    }));
    setFormErrors((current) => ({ ...current, packageId: undefined }));
  }

  async function save(event) {
    event.preventDefault();
    setFormError('');
    setFormErrors({});
    setSaving(true);
    try {
      const response = await api.post('/admin/payments', {
        studentId: Number(form.studentId),
        packageId: form.packageId ? Number(form.packageId) : null,
        amount: Number(form.amount),
        method: form.method,
        reference: form.reference || undefined,
        status: form.status,
        activateSubscription: form.activateSubscription && form.status === 'completed',
      });
      toast(response.data.data.message || 'Payment recorded.');
      setModalOpen(false);
      load();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not record the payment.'));
      setFormErrors(getFieldErrors(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Finance"
        title="Payments"
        description="Record student meal payments and activate their meal subscriptions."
        actions={
          <>
            <Badge tone="neutral">{data.pagination.total} payments</Badge>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Record payment
            </Button>
          </>
        }
      />

      <Card className="mb-5 p-4">
        <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr_auto]">
          <SearchInput value={search} onChange={setSearch} placeholder="Search student, email, number or reference" />
          <Select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by payment status"
          >
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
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
                    <th scope="col">Reference</th>
                    <th scope="col">Package</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Status</th>
                    <th scope="col">Recorded</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <p className="font-semibold text-navy-800">{payment.full_name}</p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{payment.student_number || 'No student number'}</p>
                      </td>
                      <td>
                        <p className="font-mono text-[11px] font-medium text-navy-700">{payment.reference}</p>
                        <p className="mt-0.5 text-[11px] text-navy-400">{METHOD_LABELS[payment.method] || titleCase(payment.method)}</p>
                      </td>
                      <td className="text-xs text-navy-600">{payment.package_name || 'No package'}</td>
                      <td>
                        <p className="text-sm font-bold text-navy-900">{formatCurrency(payment.amount)}</p>
                        {payment.paid_at && (
                          <p className="mt-0.5 text-[10px] text-navy-400">Paid {formatDateTime(payment.paid_at)}</p>
                        )}
                      </td>
                      <td>
                        <Badge tone={STATUS_TONES[payment.status] || 'neutral'}>{titleCase(payment.status)}</Badge>
                      </td>
                      <td>
                        <p className="text-[11px] text-navy-500">{formatDateTime(payment.created_at)}</p>
                        <p className="mt-0.5 text-[10px] text-navy-400">
                          by {payment.recorded_by_name || 'System'}
                        </p>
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
            icon={ReceiptText}
            title="No payments found"
            description="Record a student payment or adjust the current filters."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Record payment
              </Button>
            }
          />
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record student payment"
        description="A completed payment can activate a new meal subscription immediately."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving} disabled={optionsLoading}>
              <CreditCard className="h-4 w-4" /> Record payment
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          {!optionsLoading && !students.length && (
            <Alert tone="warning">There are no active students. Create or activate a student first.</Alert>
          )}
          <FormField label="Student" htmlFor="paymentStudent" error={formErrors.studentId} required>
            <Select
              id="paymentStudent"
              value={form.studentId}
              onChange={(event) => update('studentId', event.target.value)}
              invalid={Boolean(formErrors.studentId)}
              disabled={optionsLoading}
              required
            >
              <option value="">{optionsLoading ? 'Loading students…' : 'Select a student'}</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.fullName} · {student.studentNumber}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Meal package" htmlFor="paymentPackage" error={formErrors.packageId} hint="Select a package to activate a subscription.">
              <Select
                id="paymentPackage"
                value={form.packageId}
                onChange={(event) => selectPackage(event.target.value)}
                invalid={Boolean(formErrors.packageId)}
                disabled={optionsLoading}
              >
                <option value="">No package</option>
                {packages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.name} · {formatCurrency(pkg.price)}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Amount (RWF)" htmlFor="paymentAmount" error={formErrors.amount} required>
              <Input
                id="paymentAmount"
                type="number"
                min="1"
                step="1"
                value={form.amount}
                onChange={(event) => update('amount', event.target.value)}
                invalid={Boolean(formErrors.amount)}
                required
              />
            </FormField>
            <FormField label="Payment method" htmlFor="paymentMethod" error={formErrors.method} required>
              <Select id="paymentMethod" value={form.method} onChange={(event) => update('method', event.target.value)}>
                <option value="mobile_money">Mobile money</option>
                <option value="bank">Bank transfer</option>
                <option value="cash">Cash</option>
              </Select>
            </FormField>
            <FormField label="Payment status" htmlFor="paymentStatus" error={formErrors.status} required>
              <Select
                id="paymentStatus"
                value={form.status}
                onChange={(event) => {
                  const next = event.target.value;
                  setForm((current) => ({
                    ...current,
                    status: next,
                    activateSubscription: next === 'completed' ? current.activateSubscription : false,
                  }));
                }}
              >
                <option value="completed">Completed</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
              </Select>
            </FormField>
          </div>
          <FormField label="Payment reference" htmlFor="paymentReference" error={formErrors.reference} hint="Leave blank to generate a reference automatically.">
            <Input
              id="paymentReference"
              value={form.reference}
              onChange={(event) => update('reference', event.target.value)}
              placeholder="e.g. MOMO-847392"
              invalid={Boolean(formErrors.reference)}
            />
          </FormField>
          <Checkbox
            label="Activate meal subscription"
            description="Replaces the student's current active plan and starts today. Only applies to completed payments with a selected package."
            checked={form.activateSubscription}
            disabled={form.status !== 'completed' || !form.packageId}
            onChange={(event) => update('activateSubscription', event.target.checked)}
          />
          {form.activateSubscription && form.status === 'completed' && form.packageId && (
            <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-xs leading-5 text-emerald-700">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
              The current plan will be cancelled and the selected package will be active from today.
            </div>
          )}
          {!form.packageId && (
            <div className="flex items-start gap-2 rounded-xl bg-cream p-3 text-xs leading-5 text-navy-500">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0" />
              A payment can be recorded without a package, but no meal subscription will be activated.
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
