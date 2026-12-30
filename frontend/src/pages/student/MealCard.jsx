import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Clock3,
  Copy,
  Info,
  KeyRound,
  LockKeyhole,
  Moon,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sun,
  UtensilsCrossed,
} from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  PageHeader,
  Spinner,
  buttonStyles,
} from '../../components/ui';
import { capitalize, formatDate, formatTime, titleCase } from '../../utils/format';

export default function MealCard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [backup, setBackup] = useState(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupError, setBackupError] = useState('');
  const [backupSecondsLeft, setBackupSecondsLeft] = useState(0);
  const [backupCopied, setBackupCopied] = useState(false);
  const autoRefreshRef = useRef(false);
  const didLoadRef = useRef(false);
  const dataRef = useRef(null);

  async function load() {
    if (dataRef.current) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const response = await api.post('/meals/qr-token');
      dataRef.current = response.data.data;
      setData(response.data.data);
      autoRefreshRef.current = false;
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Could not generate a meal card code.'));
      autoRefreshRef.current = true;
      if (!dataRef.current) setData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadBackup() {
    setBackupLoading(true);
    setBackupError('');
    setBackupCopied(false);
    try {
      const response = await api.post('/meals/backup-code');
      setBackup(response.data.data);
    } catch (requestError) {
      setBackupError(getErrorMessage(requestError, 'Could not generate a backup code.'));
    } finally {
      setBackupLoading(false);
    }
  }

  async function copyBackupCode() {
    if (!backup?.code) return;
    try {
      await navigator.clipboard.writeText(backup.code);
      setBackupCopied(true);
      window.setTimeout(() => setBackupCopied(false), 2000);
    } catch {
      setBackupCopied(false);
    }
  }

  useEffect(() => {
    if (didLoadRef.current) return;
    didLoadRef.current = true;
    load();
  }, []);

  useEffect(() => {
    if (!backup?.expiresAt) return undefined;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((new Date(backup.expiresAt).getTime() - Date.now()) / 1000));
      setBackupSecondsLeft(remaining);
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [backup]);

  useEffect(() => {
    if (!data?.expiresAt) return undefined;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((new Date(data.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && !autoRefreshRef.current) {
        autoRefreshRef.current = true;
        load();
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [data]);

  const total = data?.ttlSeconds || 120;
  const progress = Math.max(0, Math.min(100, (secondsLeft / total) * 100));
  const minutes = Math.floor(secondsLeft / 60);
  const seconds = String(secondsLeft % 60).padStart(2, '0');
  const backupMinutes = Math.floor(backupSecondsLeft / 60);
  const backupClock = `${backupMinutes}:${String(backupSecondsLeft % 60).padStart(2, '0')}`;
  const lunch = data?.meals?.find((meal) => meal.mealType === 'lunch');
  const dinner = data?.meals?.find((meal) => meal.mealType === 'dinner');

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Digital meal card"
        title="Your meal QR code"
        description="Present this code to restaurant staff. It is personal, single-use and refreshes automatically."
        actions={
          <Link to="/student/history" className={buttonStyles('outline', 'md')}>
            Meal history
          </Link>
        }
      />

      {error && (
        <Alert tone="error" title="Meal code unavailable" className="mb-5">
          {error}
        </Alert>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_0.9fr]">
        <Card className="overflow-hidden">
          <div className="border-b border-navy-100 bg-navy-950 bg-university-grid px-6 py-5 text-white">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">University meal card</p>
                <h2 className="mt-1.5 font-display text-xl font-semibold">{user.fullName}</h2>
                <p className="mt-0.5 text-xs text-navy-300">
                  {user.studentNumber} · {user.program}
                </p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-500 text-navy-950">
                <UtensilsCrossed className="h-5 w-5" />
              </span>
            </div>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 text-navy-500">
                <Spinner className="h-8 w-8" />
                <p className="text-sm font-medium">Generating a secure code...</p>
              </div>
            ) : data ? (
              <>
                <div className="mx-auto flex max-w-sm flex-col items-center">
                  <div className="relative rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
                    <QRCodeSVG
                      value={data.qrPayload}
                      size={228}
                      level="M"
                      fgColor="#0b2545"
                      bgColor="#ffffff"
                      aria-label="Your secure meal QR code"
                    />
                    <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                      <ShieldCheck className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="mt-5 w-full max-w-sm">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="flex items-center gap-1.5 text-navy-500">
                        <Clock3 className="h-3.5 w-3.5" />
                        {secondsLeft > 0 ? `Expires in ${minutes}:${seconds}` : 'Refreshing code...'}
                      </span>
                      <span className={secondsLeft > 20 ? 'text-emerald-600' : 'text-amber-600'}>
                        {secondsLeft > 0 ? 'Active' : 'Expired'}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
                      <div
                        className={`h-full rounded-full transition-all duration-1000 ${
                          secondsLeft > 20 ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-4 w-full"
                      onClick={load}
                      loading={refreshing}
                    >
                      <RefreshCw className="h-4 w-4" /> Refresh code now
                    </Button>
                  </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <div className={`rounded-xl border p-3.5 ${lunch ? 'border-emerald-200 bg-emerald-50' : 'border-navy-100 bg-cream'}`}>
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-500">
                        <Sun className="h-3.5 w-3.5 text-gold-600" /> Lunch
                      </p>
                      {lunch ? <Badge tone="success">Served</Badge> : <Badge tone="gold">Available</Badge>}
                    </div>
                    <p className="mt-1.5 text-xs text-navy-500">
                      {lunch ? `Collected at ${formatTime(lunch.servedAt)}` : 'Ready to collect today'}
                    </p>
                  </div>
                  <div className={`rounded-xl border p-3.5 ${dinner ? 'border-emerald-200 bg-emerald-50' : 'border-navy-100 bg-cream'}`}>
                    <div className="flex items-center justify-between">
                      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-500">
                        <Moon className="h-3.5 w-3.5 text-sky-600" /> Dinner
                      </p>
                      {dinner ? <Badge tone="success">Served</Badge> : <Badge tone="gold">Available</Badge>}
                    </div>
                    <p className="mt-1.5 text-xs text-navy-500">
                      {dinner ? `Collected at ${formatTime(dinner.servedAt)}` : 'Ready to collect today'}
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex min-h-[340px] flex-col items-center justify-center px-4 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-400">
                  <QrCode className="h-7 w-7" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-navy-800">No meal code available</h3>
                <p className="mt-1 max-w-sm text-sm text-navy-500">
                  {error ||
                    'An active meal subscription is required to generate a code. Contact the restaurant or Finance Office.'}
                </p>
                <Button className="mt-5" onClick={load} loading={refreshing}>
                  Try again
                </Button>
              </div>
            )}
          </div>
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Current plan"
              description="Your meal entitlement is checked automatically when staff scan the code."
              icon={UtensilsCrossed}
            />
            <div className="px-5 pb-5 pt-4">
              {data?.subscription ? (
                <>
                  <div className="flex items-center justify-between gap-3 rounded-xl bg-navy-950 px-4 py-3.5 text-white">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Package</p>
                      <p className="mt-0.5 text-sm font-semibold">{data.subscription.packageName}</p>
                    </div>
                    <Badge tone="success" className="bg-emerald-400/15 text-emerald-300 ring-emerald-400/30">
                      Active
                    </Badge>
                  </div>
                  <dl className="mt-4 space-y-2.5 text-sm">
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Meals included</dt>
                      <dd className="font-semibold text-navy-800">
                        {data.subscription.mealScope === 'both'
                          ? 'Lunch & dinner'
                          : capitalize(data.subscription.mealScope)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Valid until</dt>
                      <dd className="font-semibold text-navy-800">{formatDate(data.subscription.endDate)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Days remaining</dt>
                      <dd className="font-semibold text-navy-800">{data.subscription.daysRemaining}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Remaining today</dt>
                      <dd className="font-semibold text-navy-800">
                        {data.remainingMeals.map((meal) => titleCase(meal)).join(' & ')}
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-navy-500">
                  Plan details will appear here once an active subscription is available.
                </p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="QR not working? Backup code"
              description="Generate a short one-time code to read aloud to restaurant staff."
              icon={KeyRound}
              action={backup ? <Badge tone={backupSecondsLeft > 0 ? 'success' : 'danger'}>{backupSecondsLeft > 0 ? 'Active' : 'Expired'}</Badge> : null}
            />
            <div className="px-5 pb-5 pt-4">
              {backupError && (
                <Alert tone="error" className="mb-3">
                  {backupError}
                </Alert>
              )}

              {backup ? (
                <div>
                  <div className="rounded-2xl border border-navy-100 bg-navy-950 px-4 py-5 text-center text-white">
                    <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gold-400">
                      One-time backup code
                    </p>
                    <p className="mt-2 font-mono text-3xl font-bold tracking-[0.18em]">{backup.code}</p>
                    <p className="mt-2 text-xs text-navy-300">
                      Student number: <span className="font-semibold text-white">{user.studentNumber}</span>
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs font-medium">
                    <span className="flex items-center gap-1.5 text-navy-500">
                      <Clock3 className="h-3.5 w-3.5" />
                      {backupSecondsLeft > 0 ? `Expires in ${backupClock}` : 'Expired — generate a new code'}
                    </span>
                    <span className="text-navy-400">Single use</span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={copyBackupCode} disabled={backupSecondsLeft <= 0}>
                      <Copy className="h-4 w-4" /> {backupCopied ? 'Copied' : 'Copy'}
                    </Button>
                    <Button size="sm" onClick={loadBackup} loading={backupLoading}>
                      <RefreshCw className="h-4 w-4" /> New code
                    </Button>
                  </div>

                  <p className="mt-3 text-[11px] leading-5 text-navy-400">
                    Read this code to staff only after they confirm your student ID. It expires after about
                    three minutes, works only once, and locks after {backup.maxAttempts} wrong attempts.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-navy-500">
                    Use this when the camera cannot scan your QR code or your screen is damaged. The code is
                    checked against your active plan and today&apos;s meal eligibility, just like the QR code.
                  </p>
                  <Button className="mt-4 w-full" onClick={loadBackup} loading={backupLoading}>
                    <KeyRound className="h-4 w-4" /> Generate backup code
                  </Button>
                  <p className="mt-2 text-[11px] leading-5 text-navy-400">
                    For your security, show your student ID to staff before reading the code aloud.
                  </p>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="How to use your meal card" icon={Info} />
            <ol className="space-y-3 px-5 pb-5 pt-4 text-sm text-navy-600">
              {[
                'Open this page when you reach the restaurant.',
                'Show the QR code to restaurant staff.',
                'Staff scan it to verify your active plan and today’s eligibility.',
                'If the QR cannot be scanned, generate a backup code and read it to staff.',
                'Your meal is recorded instantly. Each meal can only be collected once per day.',
              ].map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-[10px] font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="leading-5">{step}</span>
                </li>
              ))}
            </ol>
          </Card>

          <Alert tone="info" title="Keep your codes private">
            <span className="flex items-start gap-2">
              <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
              Do not screenshot or share your QR code or backup code. They expire quickly and meal collection is
              recorded against your student account.
            </span>
          </Alert>

          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Duplicate collection is blocked by the system.
          </div>
        </div>
      </div>
    </div>
  );
}
