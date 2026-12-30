import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock3,
  Keyboard,
  KeyRound,
  Moon,
  QrCode,
  ScanLine,
  Sun,
  UtensilsCrossed,
  Users,
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import api, { getErrorMessage } from '../../api/client';
import { useToast } from '../../context/ToastContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Input,
  PageHeader,
  PageLoader,
  StatCard,
} from '../../components/ui';
import { formatDate, formatTime, titleCase } from '../../utils/format';

export default function StaffScanner() {
  const { toast } = useToast();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mealType, setMealType] = useState('lunch');
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [manualToken, setManualToken] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [studentNumber, setStudentNumber] = useState('');
  const [backupCode, setBackupCode] = useState('');
  const [backupVerifying, setBackupVerifying] = useState(false);
  const [result, setResult] = useState(null);
  const [verifyError, setVerifyError] = useState('');
  const scannerRef = useRef(null);
  const verifyingRef = useRef(false);

  async function load() {
    try {
      const response = await api.get('/staff/overview');
      setOverview(response.data.data);
      if (response.data.data.currentWindow) setMealType(response.data.data.currentWindow);
    } catch (requestError) {
      toast(getErrorMessage(requestError, 'Could not load scanner data.'), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const interval = window.setInterval(load, 60000);
    return () => {
      window.clearInterval(interval);
      const instance = scannerRef.current;
      scannerRef.current = null;
      if (instance) {
        instance.stop().catch(() => {});
      }
    };
  }, []);

  async function stopCamera() {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        await instance.stop();
      } catch {
        // The camera may already be stopped.
      }
      try {
        await instance.clear();
      } catch {
        // Clearing is best-effort.
      }
    }
    setScanning(false);
  }

  async function startCamera() {
    setScanError('');
    setVerifyError('');
    setScanning(true);
    window.setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('staff-qr-reader');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            if (verifyingRef.current) return;
            stopCamera();
            verifyToken(decodedText);
          },
          () => {}
        );
      } catch (error) {
        scannerRef.current = null;
        setScanning(false);
        setScanError(
          'The camera could not be started. Check camera permissions or use manual token entry below.'
        );
      }
    }, 120);
  }

  async function verifyToken(tokenValue) {
    const token = String(tokenValue || '').trim();
    if (!token) {
      setVerifyError('Paste or scan a meal card code first.');
      return;
    }
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    setVerifyError('');
    setResult(null);
    try {
      const response = await api.post('/staff/verify', { token, mealType });
      setResult(response.data.data);
      setManualToken('');
      toast(`${response.data.data.student.fullName}'s ${response.data.data.mealType} was verified.`);
      load();
    } catch (requestError) {
      setVerifyError(getErrorMessage(requestError, 'Meal verification failed.'));
    } finally {
      setVerifying(false);
      verifyingRef.current = false;
    }
  }

  function submitManual(event) {
    event.preventDefault();
    verifyToken(manualToken);
  }

  async function submitBackup(event) {
    event.preventDefault();
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setBackupVerifying(true);
    setVerifyError('');
    setResult(null);
    try {
      const response = await api.post('/staff/verify-backup', {
        studentNumber: studentNumber.trim(),
        code: backupCode.trim(),
        mealType,
      });
      setResult(response.data.data);
      setStudentNumber('');
      setBackupCode('');
      toast(
        `${response.data.data.student.fullName}'s ${response.data.data.mealType} was verified with a backup code.`
      );
      load();
    } catch (requestError) {
      setVerifyError(getErrorMessage(requestError, 'Backup code verification failed.'));
    } finally {
      setBackupVerifying(false);
      verifyingRef.current = false;
    }
  }

  if (loading) return <PageLoader />;

  const counts = overview?.counts || { total: 0, lunch: 0, dinner: 0, students: 0 };

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow={`${formatDate(overview?.date)} · ${overview?.staff?.restaurantName || 'Main Campus Restaurant'}`}
        title="Scan & verify meals"
        description="Scan a student's secure QR code, enter the code manually, or verify a one-time backup code when the QR cannot be scanned."
        actions={
          <Badge tone={scanning ? 'success' : 'neutral'}>{scanning ? 'Camera active' : 'Camera idle'}</Badge>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Meals served today" value={counts.total} icon={UtensilsCrossed} tone="navy" />
        <StatCard label="Lunch served" value={counts.lunch} icon={Sun} tone="gold" />
        <StatCard label="Dinner served" value={counts.dinner} icon={Moon} tone="sky" />
        <StatCard label="Students served" value={counts.students} icon={Users} tone="green" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="overflow-hidden">
          <CardHeader
            title="Meal verification"
            description="Codes are single-use and expire after about two minutes."
            icon={ScanLine}
            action={
              <Badge tone="gold">
                <Clock3 className="h-3 w-3" /> {overview?.currentWindow ? `${titleCase(overview.currentWindow)} window` : 'Service window closed'}
              </Badge>
            }
          />

          <div className="px-5 pb-5 pt-4">
            <div className="mb-4">
              <p className="mb-1.5 text-sm font-semibold text-navy-800">Meal being served</p>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-navy-50 p-1.5">
                {[
                  { value: 'lunch', label: 'Lunch', icon: Sun },
                  { value: 'dinner', label: 'Dinner', icon: Moon },
                ].map((option) => {
                  const Icon = option.icon;
                  const active = mealType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setMealType(option.value)}
                      className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                        active ? 'bg-white text-navy-900 shadow-sm' : 'text-navy-500 hover:text-navy-800'
                      }`}
                      aria-pressed={active}
                    >
                      <Icon className={`h-4 w-4 ${active ? 'text-gold-600' : ''}`} /> {option.label}
                    </button>
                  );
                })}
              </div>
              {overview?.enforceWindows && (
                <p className="mt-2 text-[11px] text-navy-400">
                  Meal windows are enforced: lunch 10:00-16:00, dinner 17:00-22:00.
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-navy-100 bg-navy-950 p-3">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-navy-900">
                <div
                  id="staff-qr-reader"
                  className={scanning ? 'h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover' : 'hidden'}
                />
                {!scanning && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/5 text-gold-400 ring-1 ring-white/10">
                      <Camera className="h-8 w-8" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-white">Camera scanner</p>
                      <p className="mt-1 text-xs leading-5 text-navy-300">
                        Point the camera at the student's meal QR code.
                      </p>
                    </div>
                    <Button variant="gold" size="sm" onClick={startCamera}>
                      <Camera className="h-4 w-4" /> Start camera
                    </Button>
                  </div>
                )}
              </div>
              {scanning && (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="flex items-center gap-2 px-1 text-[11px] font-medium text-emerald-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Scanning for a code...
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={stopCamera}
                    className="text-navy-200 hover:bg-white/10 hover:text-white"
                  >
                    <CameraOff className="h-4 w-4" /> Stop
                  </Button>
                </div>
              )}
            </div>

            {scanError && (
              <Alert tone="warning" className="mt-4">
                {scanError}
              </Alert>
            )}

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-navy-100" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-navy-300">or enter manually</span>
              <span className="h-px flex-1 bg-navy-100" />
            </div>

            <form onSubmit={submitManual} className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Keyboard className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
                <Input
                  value={manualToken}
                  onChange={(event) => setManualToken(event.target.value)}
                  placeholder="Paste MEALCARD code"
                  className="pl-9 font-mono text-xs"
                  aria-label="Meal card token"
                />
              </div>
              <Button type="submit" loading={verifying} disabled={!manualToken.trim()}>
                <QrCode className="h-4 w-4" /> Verify meal
              </Button>
            </form>
            <p className="mt-2 text-[11px] text-navy-400">
              Use manual entry when a student's screen cannot be scanned or the camera is unavailable.
            </p>

            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-navy-100" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-navy-300">
                QR not working? use backup code
              </span>
              <span className="h-px flex-1 bg-navy-100" />
            </div>

            <form onSubmit={submitBackup} className="space-y-2">
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input
                  value={studentNumber}
                  onChange={(event) => setStudentNumber(event.target.value)}
                  placeholder="Student number"
                  className="font-mono text-xs"
                  aria-label="Student number"
                />
                <Input
                  value={backupCode}
                  onChange={(event) => setBackupCode(event.target.value.toUpperCase())}
                  placeholder="ABCD-EFGH"
                  className="font-mono text-xs uppercase tracking-widest"
                  maxLength={9}
                  aria-label="Backup meal code"
                />
                <Button
                  type="submit"
                  variant="gold"
                  loading={backupVerifying}
                  disabled={!studentNumber.trim() || !backupCode.trim()}
                >
                  <KeyRound className="h-4 w-4" /> Verify code
                </Button>
              </div>
            </form>
            <p className="mt-2 text-[11px] leading-5 text-navy-400">
              Ask the student to read the one-time code from their Meal Card. Confirm their student ID first.
              Codes are single-use, expire after about three minutes and lock after five wrong attempts.
            </p>
          </div>
        </Card>

        <div className="space-y-5">
          <Card className="min-h-[300px]">
            <CardHeader title="Verification result" description="The result of the latest scan appears here." icon={CheckCircle2} />
            <div className="px-5 pb-5 pt-4">
              {verifyError && (
                <Alert tone="error" title="Meal not verified">
                  {verifyError}
                </Alert>
              )}
              {result && (
                <div className="animate-fade-up">
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm">
                      <CheckCircle2 className="h-7 w-7" />
                    </span>
                    <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-700">
                      Meal recorded successfully
                    </p>
                    <h3 className="mt-1 text-xl font-semibold text-emerald-950">{result.student.fullName}</h3>
                    <p className="mt-0.5 text-sm text-emerald-800">{result.student.studentNumber}</p>
                    <p className="text-xs text-emerald-700">{result.student.program}</p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <Badge tone="success">
                        {result.mealType === 'lunch' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
                        {titleCase(result.mealType)}
                      </Badge>
                      <Badge tone="neutral">{formatTime(result.servedAt)}</Badge>
                      <Badge tone={result.method === 'backup_code' ? 'gold' : 'info'}>
                        {result.method === 'backup_code' ? <KeyRound className="h-3 w-3" /> : <QrCode className="h-3 w-3" />}
                        {result.method === 'backup_code' ? 'Backup code' : 'QR code'}
                      </Badge>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-2.5 text-xs">
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Meal plan</dt>
                      <dd className="font-semibold text-navy-800">{result.subscription.packageName}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Plan valid until</dt>
                      <dd className="font-semibold text-navy-800">{formatDate(result.subscription.endDate)}</dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Today's meals</dt>
                      <dd className="font-semibold text-navy-800">
                        {result.todayMeals.map((meal) => titleCase(meal.mealType)).join(', ') || '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-3">
                      <dt className="text-navy-400">Verification ID</dt>
                      <dd className="font-mono font-semibold text-navy-800">{result.verificationId}</dd>
                    </div>
                  </dl>
                  <div className="mt-4 rounded-xl bg-cream px-3 py-2.5 text-[11px] leading-5 text-navy-500">
                    Ask the student to save this verification ID if they need to raise a query with the restaurant
                    supervisor.
                  </div>
                </div>
              )}
              {!result && !verifyError && (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-50 text-navy-400">
                    <ScanLine className="h-6 w-6" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-navy-700">Waiting for a scan</p>
                  <p className="mt-1 max-w-xs text-xs leading-5 text-navy-400">
                    Start the camera or enter a code manually. Eligibility, duplicate meals and subscription status
                    are checked automatically.
                  </p>
                </div>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Recent verifications" description="Latest meals served today." icon={Clock3} />
            <div className="px-5 pb-5 pt-4">
              {overview?.recent?.length ? (
                <ul className="divide-y divide-navy-50">
                  {overview.recent.slice(0, 5).map((record) => (
                    <li key={record.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          record.meal_type === 'lunch' ? 'bg-gold-50 text-gold-700' : 'bg-sky-50 text-sky-700'
                        }`}
                      >
                        {record.meal_type === 'lunch' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-navy-800">{record.full_name}</p>
                        <p className="text-[10px] text-navy-400">
                          {record.student_number} · {titleCase(record.meal_type)}
                        </p>
                      </div>
                      <span className="text-[10px] font-medium text-navy-400">{formatTime(record.served_at)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  icon={UtensilsCrossed}
                  title="No meals served yet"
                  description="Verified meals will appear here as they are recorded."
                  className="py-6"
                />
              )}
            </div>
          </Card>
        </div>
      </div>

      <Alert tone="info" title="Verification rules" className="mt-5">
        <ul className="mt-1 grid gap-1 text-xs sm:grid-cols-4">
          <li>Each student may collect lunch once per day.</li>
          <li>Each student may collect dinner once per day.</li>
          <li>A QR code is valid for one scan only and expires quickly.</li>
          <li>A backup code is single-use, expires in 3 minutes and locks after 5 wrong attempts.</li>
        </ul>
      </Alert>

      <div className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-navy-400">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        If a student disputes a verification, note the verification ID and contact the restaurant supervisor. Do not
        serve a second meal without an administrator's approval.
      </div>
    </div>
  );
}
