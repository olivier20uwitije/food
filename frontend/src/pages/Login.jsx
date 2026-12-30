import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, GraduationCap, Lock, Mail, ScanLine, ShieldCheck, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage, getFieldErrors } from '../api/client';
import { roleHome } from '../utils/format';
import { Alert, Button, FormField, Input } from '../components/ui';

export default function Login() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});
    setLoading(true);
    try {
      const user = await login(form);
      toast(`Welcome back, ${user.fullName.split(' ')[0]}.`);
      const target = location.state?.from;
      navigate(target && target.startsWith('/') ? target : roleHome(user.role), { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to sign in. Please try again.'));
      setFieldErrors(getFieldErrors(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen bg-cream">
      <div className="flex w-full flex-col lg:w-[54%]">
        <header className="flex items-center justify-between px-5 py-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3" aria-label="UniMeal home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-400">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-display text-xl font-bold leading-none text-navy-900">UniMeal</span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.18em] text-navy-400">
                University Services
              </span>
            </span>
          </Link>
        </header>

        <div className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
          <div className="w-full max-w-md animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-navy-50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-navy-600">
              <Lock className="h-3.5 w-3.5" /> Secure sign in
            </span>
            <h1 className="mt-5 text-3xl font-semibold text-navy-900 sm:text-4xl">Welcome back</h1>
            <p className="mt-2 text-sm text-navy-500">
              Sign in to access your meal card, restaurant tools or administration console.
            </p>

            {error && (
              <Alert tone="error" className="mt-5">
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <FormField label="University email" htmlFor="email" error={fieldErrors.email} required>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@university.ac.rw"
                    className="pl-9"
                    value={form.email}
                    onChange={(event) => update('email', event.target.value)}
                    invalid={Boolean(fieldErrors.email)}
                    required
                  />
                </div>
              </FormField>

              <FormField label="Password" htmlFor="password" error={fieldErrors.password} required>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    className="pl-9 pr-10"
                    value={form.password}
                    onChange={(event) => update('password', event.target.value)}
                    invalid={Boolean(fieldErrors.password)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 transition hover:text-navy-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </FormField>

              <Button type="submit" size="lg" className="w-full" loading={loading}>
                Sign in <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

          </div>
        </div>
      </div>

      <div className="relative hidden w-[46%] overflow-hidden bg-navy-950 bg-university-grid lg:block">
        <div className="absolute -left-16 top-24 h-64 w-64 rounded-full bg-gold-500/10 blur-3xl" />
        <div className="absolute -right-10 bottom-10 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-400">A connected campus</p>
            <h2 className="mt-4 max-w-md text-3xl font-semibold leading-tight text-white">
              A better meal experience starts with a secure digital card.
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-navy-200">
              No more lost paper slips. Every lunch and dinner is verified once, recorded instantly and visible
              to the people who need it.
            </p>
          </div>
          <div className="space-y-3">
            {[
              { icon: ScanLine, title: 'Fast verification', text: 'Single-use QR codes with a two-minute lifetime.' },
              { icon: ShieldCheck, title: 'Privacy and integrity', text: 'Role-based access and a complete audit trail.' },
              { icon: GraduationCap, title: 'Student information', text: 'Bilingual AI guidance from approved university content.' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-navy-950">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-navy-300">{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="rounded-2xl border border-white/10 bg-navy-900/60 p-4 text-xs text-navy-300">
            <p className="font-semibold text-white">University Notice</p>
            <p className="mt-1 leading-5">
              Never share your password or meal QR code with another student. Meal cards are personal and
              single-use.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
