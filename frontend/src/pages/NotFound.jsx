import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { buttonStyles } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { roleHome } from '../utils/format';

export default function NotFound() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4">
      <div className="w-full max-w-lg rounded-3xl border border-navy-100 bg-white p-8 text-center shadow-card">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-50 text-navy-500">
          <Compass className="h-8 w-8" />
        </span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-gold-600">Error 404</p>
        <h1 className="mt-2 text-3xl font-semibold text-navy-900">Page not found</h1>
        <p className="mt-2 text-sm text-navy-500">
          The page you are looking for may have been moved or does not exist.
        </p>
        <Link to={user ? roleHome(user.role) : '/'} className={buttonStyles('primary', 'md', 'mt-6')}>
          <ArrowLeft className="h-4 w-4" /> {user ? 'Back to dashboard' : 'Back to home'}
        </Link>
      </div>
    </div>
  );
}
