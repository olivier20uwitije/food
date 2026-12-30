import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  CalendarDays,
  GraduationCap,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  UtensilsCrossed,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage, getFieldErrors } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  FormField,
  Input,
  PageHeader,
  PageLoader,
} from '../../components/ui';
import Avatar from '../../components/Avatar';
import { capitalize, formatCurrency, formatDate, titleCase } from '../../utils/format';

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState(user?.phone || '');
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/students/subscription')
      .then((response) => {
        if (active) setSubscription(response.data.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function savePhone(event) {
    event.preventDefault();
    setPhoneError('');
    setPhoneSaving(true);
    try {
      await api.patch('/students/profile', { phone });
      await refreshUser();
      toast('Phone number updated.');
    } catch (requestError) {
      const errors = getFieldErrors(requestError);
      setPhoneError(errors.phone || getErrorMessage(requestError));
    } finally {
      setPhoneSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setPasswordError('');
    setPasswordErrors({});
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }
    setPasswordSaving(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast('Password changed successfully.');
    } catch (requestError) {
      setPasswordErrors(getFieldErrors(requestError));
      setPasswordError(getErrorMessage(requestError, 'Could not change your password.'));
    } finally {
      setPasswordSaving(false);
    }
  }

  if (!user) return null;

  const activePlan = subscription?.active;
  const planHistory = subscription?.history || [];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Account settings"
        title="My profile"
        description="Review your student details, meal plan and account security."
      />

      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="space-y-5">
          <Card>
            <div className="bg-navy-950 bg-university-grid px-5 py-6 text-white">
              <div className="flex items-center gap-4">
                <Avatar user={user} size="lg" rounded="rounded-2xl" />
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-semibold">{user.fullName}</h2>
                  <p className="mt-0.5 text-xs text-navy-300">{user.studentNumber}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge tone="gold">{titleCase(user.role)}</Badge>
                    <Badge tone="success" className="bg-emerald-400/15 text-emerald-300 ring-emerald-400/30">
                      {titleCase(user.status)}
                    </Badge>
                  </div>
                </div>
              </div>
            </div>
            <dl className="divide-y divide-navy-50 px-5 py-2">
              {[
                { icon: GraduationCap, label: 'Programme', value: user.program },
                { icon: UserRound, label: 'Department', value: user.department || '—' },
                { icon: CalendarDays, label: 'Year of study', value: user.yearOfStudy ? `Year ${user.yearOfStudy}` : '—' },
                { icon: Mail, label: 'University email', value: user.email },
              ].map((row) => {
                const Icon = row.icon;
                return (
                  <div key={row.label} className="flex items-center gap-3 py-3.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-50 text-navy-500">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-navy-400">{row.label}</dt>
                      <dd className="truncate text-sm font-medium text-navy-800">{row.value}</dd>
                    </div>
                  </div>
                );
              })}
            </dl>
          </Card>

          <Card>
            <CardHeader title="Meal plan" description="Your current subscription and recent plan history." icon={UtensilsCrossed} />
            <div className="px-5 pb-5 pt-4">
              {loading ? (
                <PageLoader />
              ) : activePlan ? (
                <>
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-emerald-900">{activePlan.packageName}</p>
                      <p className="mt-0.5 text-xs text-emerald-700">
                        {activePlan.mealScope === 'both'
                          ? 'Lunch & dinner'
                          : capitalize(activePlan.mealScope)}{' '}
                        · ends {formatDate(activePlan.endDate)}
                      </p>
                    </div>
                    <Badge tone="success">Active</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-cream px-3 py-2.5">
                      <p className="font-bold uppercase tracking-wider text-navy-400">Days remaining</p>
                      <p className="mt-1 text-base font-semibold text-navy-900">{activePlan.daysRemaining}</p>
                    </div>
                    <div className="rounded-xl bg-cream px-3 py-2.5">
                      <p className="font-bold uppercase tracking-wider text-navy-400">Plan value</p>
                      <p className="mt-1 text-base font-semibold text-navy-900">{formatCurrency(activePlan.price)}</p>
                    </div>
                  </div>
                </>
              ) : (
                <Alert tone="warning">
                  No active meal subscription. Visit the Finance Office or restaurant to activate a plan.
                </Alert>
              )}

              {planHistory.length > 1 && (
                <div className="mt-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Recent plans</p>
                  <ul className="mt-2 divide-y divide-navy-50">
                    {planHistory.slice(0, 4).map((plan) => (
                      <li key={plan.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div>
                          <p className="text-xs font-semibold text-navy-700">{plan.package_name}</p>
                          <p className="text-[10px] text-navy-400">
                            {formatDate(plan.start_date)} – {formatDate(plan.end_date)}
                          </p>
                        </div>
                        <Badge
                          tone={
                            plan.status === 'active' ? 'success' : plan.status === 'cancelled' ? 'danger' : 'neutral'
                          }
                        >
                          {titleCase(plan.status)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          <div className="flex items-start gap-3 rounded-2xl border border-navy-100 bg-white p-4 text-xs leading-5 text-navy-500">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            Your password is stored using a one-way hash. University staff will never ask for your password or
            one-time codes.
          </div>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Contact details"
              description="Update the phone number used for university communication."
              icon={Phone}
            />
            <form onSubmit={savePhone} className="space-y-4 px-5 pb-5 pt-4">
              {phoneError && <Alert tone="error">{phoneError}</Alert>}
              <FormField label="Phone number" htmlFor="phone">
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
                  <Input
                    id="phone"
                    className="pl-9"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="+250 7XX XXX XXX"
                    autoComplete="tel"
                  />
                </div>
              </FormField>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-navy-400">Email and student number are managed by the Registrar.</p>
                <Button type="submit" loading={phoneSaving}>
                  Save changes
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Change password"
              description="Use at least 8 characters, including a letter and a number."
              icon={KeyRound}
            />
            <form onSubmit={changePassword} className="space-y-4 px-5 pb-5 pt-4">
              {passwordError && <Alert tone="error">{passwordError}</Alert>}
              <FormField label="Current password" htmlFor="currentPassword" error={passwordErrors.currentPassword} required>
                <Input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  value={passwordForm.currentPassword}
                  onChange={(event) =>
                    setPasswordForm((current) => ({ ...current, currentPassword: event.target.value }))
                  }
                  invalid={Boolean(passwordErrors.currentPassword)}
                  required
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="New password" htmlFor="newPassword" error={passwordErrors.newPassword} required>
                  <Input
                    id="newPassword"
                    type="password"
                    autoComplete="new-password"
                    value={passwordForm.newPassword}
                    onChange={(event) =>
                      setPasswordForm((current) => ({ ...current, newPassword: event.target.value }))
                    }
                    invalid={Boolean(passwordErrors.newPassword)}
                    required
                  />
                </FormField>
                <FormField
                  label="Confirm new password"
                  htmlFor="confirmPassword"
                  error={passwordErrors.confirmPassword}
                  required
                >
                  <Input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    value={passwordForm.confirmPassword}
                    onChange={(event) =>
                      setPasswordForm((current) => ({ ...current, confirmPassword: event.target.value }))
                    }
                    invalid={Boolean(passwordErrors.confirmPassword)}
                    required
                  />
                </FormField>
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={passwordSaving}>
                  Update password
                </Button>
              </div>
            </form>
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
                <Wallet className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-navy-900">Need a new meal plan?</p>
                <p className="mt-0.5 text-xs text-navy-500">Visit the Finance Office or restaurant supervisor.</p>
              </div>
            </div>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-cream px-3 py-2.5 text-[11px] leading-5 text-navy-500">
              <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              Payments are recorded by university administrators and activate your subscription automatically.
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
