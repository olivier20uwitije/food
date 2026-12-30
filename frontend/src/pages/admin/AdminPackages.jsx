import { useEffect, useState } from 'react';
import { CalendarClock, Moon, Package, Pencil, Plus, Power, Sun, Users, UtensilsCrossed } from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  ConfirmDialog,
  EmptyState,
  FormField,
  Input,
  Modal,
  PageHeader,
  PageLoader,
  Select,
  Textarea,
} from '../../components/ui';
import { formatCurrency, titleCase } from '../../utils/format';

const emptyForm = {
  name: '',
  description: '',
  mealScope: 'both',
  price: '',
  durationDays: '30',
  active: true,
};

export default function AdminPackages() {
  const { toast } = useToast();
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [statusSaving, setStatusSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/admin/packages');
      setPackages(response.data.data);
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not load meal packages.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function openCreate() {
    setForm(emptyForm);
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'create' });
  }

  function openEdit(pkg) {
    setForm({
      name: pkg.name,
      description: pkg.description || '',
      mealScope: pkg.meal_scope,
      price: String(pkg.price),
      durationDays: String(pkg.duration_days),
      active: Boolean(pkg.active),
    });
    setFormErrors({});
    setFormError('');
    setModal({ mode: 'edit', pkg });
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
        name: form.name,
        description: form.description,
        mealScope: form.mealScope,
        price: Number(form.price),
        durationDays: Number(form.durationDays),
        active: form.active,
      };
      if (modal.mode === 'create') {
        await api.post('/admin/packages', payload);
        toast('Meal package created.');
      } else {
        await api.patch(`/admin/packages/${modal.pkg.id}`, payload);
        toast('Meal package updated.');
      }
      setModal(null);
      load();
    } catch (requestError) {
      setFormError(getErrorMessage(requestError, 'Could not save the meal package.'));
      setFormErrors(getFieldErrors(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive() {
    if (!confirmTarget) return;
    setStatusSaving(true);
    try {
      await api.patch(`/admin/packages/${confirmTarget.id}`, { active: !confirmTarget.active });
      toast(`Package ${confirmTarget.active ? 'deactivated' : 'activated'}.`);
      setConfirmTarget(null);
      load();
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not update the package.'), 'error');
    } finally {
      setStatusSaving(false);
    }
  }

  const activeCount = packages.filter((pkg) => pkg.active).length;
  const subscriberTotal = packages.reduce((sum, pkg) => sum + Number(pkg.active_subscribers || 0), 0);

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Meal plans"
        title="Meal packages"
        description="Define the meal plans available to students and the prices used for payment records."
        actions={
          <>
            <Badge tone="neutral">{activeCount} active</Badge>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add package
            </Button>
          </>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <Card className="flex items-center gap-4 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700">
            <Package className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Total packages</p>
            <p className="mt-0.5 text-xl font-bold text-navy-900">{packages.length}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Power className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Active packages</p>
            <p className="mt-0.5 text-xl font-bold text-navy-900">{activeCount}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Active subscribers</p>
            <p className="mt-0.5 text-xl font-bold text-navy-900">{subscriberTotal}</p>
          </div>
        </Card>
      </div>

      {error && (
        <Alert tone="error" className="mb-5">
          {error}
        </Alert>
      )}

      {loading ? (
        <Card>
          <PageLoader />
        </Card>
      ) : packages.length ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {packages.map((pkg) => (
            <Card key={pkg.id} className={`flex flex-col p-5 ${pkg.active ? '' : 'opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    pkg.meal_scope === 'lunch'
                      ? 'bg-gold-50 text-gold-700'
                      : pkg.meal_scope === 'dinner'
                        ? 'bg-sky-50 text-sky-700'
                        : 'bg-navy-50 text-navy-700'
                  }`}
                >
                  {pkg.meal_scope === 'lunch' ? (
                    <Sun className="h-5 w-5" />
                  ) : pkg.meal_scope === 'dinner' ? (
                    <Moon className="h-5 w-5" />
                  ) : (
                    <UtensilsCrossed className="h-5 w-5" />
                  )}
                </span>
                <Badge tone={pkg.active ? 'success' : 'neutral'}>{pkg.active ? 'Active' : 'Inactive'}</Badge>
              </div>
              <h2 className="mt-4 text-base font-bold text-navy-900">{pkg.name}</h2>
              <p className="mt-1 min-h-[32px] text-xs leading-5 text-navy-400">
                {pkg.description || 'No description provided.'}
              </p>
              <div className="mt-4 flex items-end justify-between">
                <div>
                  <p className="font-display text-3xl font-semibold text-navy-900">{formatCurrency(pkg.price)}</p>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-navy-400">per student</p>
                </div>
                <div className="text-right">
                  <p className="flex items-center justify-end gap-1 text-xs font-semibold text-navy-700">
                    <CalendarClock className="h-3.5 w-3.5 text-navy-400" /> {pkg.duration_days} days
                  </p>
                  <p className="mt-0.5 text-[11px] text-navy-400">{pkg.active_subscribers} subscribers</p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-navy-50 pt-3">
                <Badge tone={pkg.meal_scope === 'both' ? 'gold' : 'info'}>
                  {titleCase(pkg.meal_scope)} meals
                </Badge>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => openEdit(pkg)} title="Edit package" aria-label={`Edit ${pkg.name}`}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setConfirmTarget(pkg)}
                    title={pkg.active ? 'Deactivate package' : 'Activate package'}
                    aria-label={`${pkg.active ? 'Deactivate' : 'Activate'} ${pkg.name}`}
                    className={pkg.active ? 'text-red-500 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}
                  >
                    <Power className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={Package}
            title="No meal packages yet"
            description="Create the first package so payments can activate student subscriptions."
            action={
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add package
              </Button>
            }
          />
        </Card>
      )}

      <Modal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        title={modal?.mode === 'edit' ? 'Edit meal package' : 'Add meal package'}
        description="Pricing and duration are applied when an administrator records a completed payment."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={save} loading={saving}>
              {modal?.mode === 'edit' ? 'Save changes' : 'Create package'}
            </Button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-4" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}
          <FormField label="Package name" htmlFor="packageName" error={formErrors.name} required>
            <Input
              id="packageName"
              value={form.name}
              onChange={(event) => update('name', event.target.value)}
              invalid={Boolean(formErrors.name)}
              required
            />
          </FormField>
          <FormField label="Description" htmlFor="packageDescription" error={formErrors.description}>
            <Textarea
              id="packageDescription"
              rows={3}
              value={form.description}
              onChange={(event) => update('description', event.target.value)}
              invalid={Boolean(formErrors.description)}
              placeholder="What the plan covers and who it is intended for."
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Meal scope" htmlFor="packageScope" error={formErrors.mealScope} required>
              <Select
                id="packageScope"
                value={form.mealScope}
                onChange={(event) => update('mealScope', event.target.value)}
              >
                <option value="both">Lunch and dinner</option>
                <option value="lunch">Lunch only</option>
                <option value="dinner">Dinner only</option>
              </Select>
            </FormField>
            <FormField label="Price (RWF)" htmlFor="packagePrice" error={formErrors.price} required>
              <Input
                id="packagePrice"
                type="number"
                min="0"
                step="1"
                value={form.price}
                onChange={(event) => update('price', event.target.value)}
                invalid={Boolean(formErrors.price)}
                required
              />
            </FormField>
            <FormField label="Duration (days)" htmlFor="packageDuration" error={formErrors.durationDays} required>
              <Input
                id="packageDuration"
                type="number"
                min="1"
                max="365"
                value={form.durationDays}
                onChange={(event) => update('durationDays', event.target.value)}
                invalid={Boolean(formErrors.durationDays)}
                required
              />
            </FormField>
          </div>
          <Checkbox
            label="Available for new subscriptions"
            description="Inactive packages remain visible in records but cannot be selected for payment."
            checked={form.active}
            onChange={(event) => update('active', event.target.checked)}
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={toggleActive}
        loading={statusSaving}
        tone={confirmTarget?.active ? 'danger' : 'primary'}
        title={confirmTarget?.active ? 'Deactivate meal package?' : 'Activate meal package?'}
        description={
          confirmTarget?.active
            ? `${confirmTarget?.name} will no longer be available for new payments. Existing subscriptions are not affected.`
            : `${confirmTarget?.name} will become selectable when recording new student payments.`
        }
        confirmLabel={confirmTarget?.active ? 'Deactivate' : 'Activate'}
      />
    </div>
  );
}
