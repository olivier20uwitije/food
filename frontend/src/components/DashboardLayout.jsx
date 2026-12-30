import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  ClipboardList,
  CreditCard,
  History,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Moon,
  Package,
  QrCode,
  ScanLine,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  Truck,
  UserCog,
  UserRound,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import api from '../api/client';
import { classNames, roleHome, timeAgo, titleCase } from '../utils/format';
import { Badge, EmptyState, Spinner } from './ui';
import Avatar from './Avatar';

const NAV = {
  student: [
    { to: '/student', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/student/meal-card', label: 'Meal Card', icon: QrCode },
    { to: '/student/history', label: 'Meal History', icon: History },
    { to: '/student/assistant', label: 'AI Assistant', icon: Sparkles },
    { to: '/student/profile', label: 'My Profile', icon: UserRound },
  ],
  staff: [
    { to: '/staff', label: 'Scan & Verify', icon: ScanLine, end: true },
    { to: '/staff/records', label: 'Meal Records', icon: ClipboardList },
  ],
  stock_manager: [
    { to: '/stock', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/stock/items', label: 'Stock Items', icon: Boxes },
    { to: '/stock/movements', label: 'Stock Movements', icon: ClipboardList },
    { to: '/stock/purchases', label: 'Purchases', icon: ShoppingCart },
    { to: '/stock/suppliers', label: 'Suppliers', icon: Truck },
    { to: '/stock/alerts', label: 'Alerts', icon: AlertTriangle },
    { to: '/stock/reports', label: 'Reports', icon: BarChart3 },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/analytics', label: 'Financial Analytics', icon: BarChart3 },
    { to: '/admin/students', label: 'Students', icon: Users },
    { to: '/admin/staff', label: 'Restaurant Staff', icon: UserCog },
    { to: '/admin/stock-managers', label: 'Stock Managers', icon: Boxes },
    { to: '/admin/packages', label: 'Meal Packages', icon: Package },
    { to: '/admin/payments', label: 'Payments', icon: CreditCard },
    { to: '/admin/meals', label: 'Meal Records', icon: UtensilsCrossed },
    { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
    { to: '/admin/knowledge', label: 'AI Knowledge', icon: Bot },
    { to: '/admin/audit', label: 'Audit Logs', icon: ShieldCheck },
  ],
};

function Brand({ compact = false }) {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="UniMeal home">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-500 text-navy-950 shadow-sm">
        <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
      </span>
      {!compact && (
        <span>
          <span className="block font-display text-xl font-bold leading-none text-white">UniMeal</span>
          <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-navy-300">
            University Services
          </span>
        </span>
      )}
    </Link>
  );
}

function SidebarContent({ nav, user, onNavigate, onLogout }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-5">
        <Brand />
      </div>
      <div className="mx-4 mb-5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
        <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-navy-300">Signed in as</p>
        <p className="mt-0.5 truncate text-sm font-semibold text-white">{user.fullName}</p>
        <p className="text-xs text-gold-300">{titleCase(user.role)}</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4 scroll-thin" aria-label="Main navigation">
        {nav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                classNames(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
                  isActive
                    ? 'bg-white/10 text-white shadow-sm ring-1 ring-white/10'
                    : 'text-navy-200 hover:bg-white/5 hover:text-white'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className={classNames('h-[18px] w-[18px]', isActive ? 'text-gold-400' : 'text-navy-300 group-hover:text-gold-300')}
                    aria-hidden="true"
                  />
                  {item.label}
                  {isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-gold-400" />}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5">
          <Avatar user={user} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
            <p className="truncate text-[11px] text-navy-300">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-navy-200 transition hover:bg-white/5 hover:text-white"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy-100 bg-white text-navy-500 transition hover:border-navy-200 hover:text-navy-800 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-300 dark:hover:border-navy-600 dark:hover:text-white"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
    >
      {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </button>
  );
}

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const wrapperRef = useRef(null);
  const [seenId, setSeenId] = useState(() => Number(localStorage.getItem('unimeal_seen_announcement') || 0));

  useEffect(() => {
    let active = true;
    api
      .get('/announcements')
      .then((response) => {
        if (active) setItems(response.data.data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function onClick(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const unread = useMemo(() => items.filter((item) => item.id > seenId).length, [items, seenId]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items.length) {
      const maxId = Math.max(...items.map((item) => item.id));
      setSeenId(maxId);
      localStorage.setItem('unimeal_seen_announcement', String(maxId));
    }
  }

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={toggle}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-navy-100 bg-white text-navy-500 transition hover:border-navy-200 hover:text-navy-800 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-300 dark:hover:border-navy-600 dark:hover:text-white"
        aria-label={`Notifications${unread ? ` (${unread} new)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute right-2 top-2 flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-gold-500" />
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft animate-fade-up dark:border-navy-800 dark:bg-navy-900">
          <div className="flex items-center justify-between border-b border-navy-100 px-4 py-3 dark:border-navy-800">
            <p className="text-sm font-semibold text-navy-900 dark:text-white">Announcements</p>
            {unread > 0 && <Badge tone="gold">{unread} new</Badge>}
          </div>
          <div className="max-h-96 overflow-y-auto scroll-thin">
            {loading ? (
              <div className="flex items-center justify-center py-10">
                <Spinner />
              </div>
            ) : items.length ? (
              items.map((item) => (
                <article key={item.id} className="border-b border-navy-50 px-4 py-3 last:border-0 dark:border-navy-800">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-sm font-semibold text-navy-800 dark:text-navy-100">{item.title}</h3>
                    <span className="shrink-0 text-[10px] font-medium text-navy-300 dark:text-navy-500">{timeAgo(item.created_at)}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-navy-500 dark:text-navy-400">{item.body}</p>
                  <div className="mt-2">
                    <Badge tone="neutral">{titleCase(item.audience)}</Badge>
                  </div>
                </article>
              ))
            ) : (
              <EmptyState
                icon={Bell}
                title="No announcements"
                description="New university announcements will appear here."
                className="py-8"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const nav = NAV[user?.role] || [];
  const activeItem = nav.find((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)
  );

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  if (!user) return null;

  return (
    <div className="min-h-screen bg-cream dark:bg-navy-950">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-lg bg-white px-4 py-2 text-sm font-semibold text-navy-900 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 bg-navy-950 bg-university-grid lg:block">
        <SidebarContent nav={nav} user={user} onLogout={handleLogout} />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-navy-950/60 backdrop-blur-sm animate-fade-in"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative h-full w-[17.5rem] max-w-[85vw] bg-navy-950 bg-university-grid shadow-2xl animate-fade-in">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-lg p-2 text-navy-300 hover:bg-white/10 hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent
              nav={nav}
              user={user}
              onNavigate={() => setMobileOpen(false)}
              onLogout={handleLogout}
            />
          </div>
        </div>
      )}

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/85 backdrop-blur-md dark:border-navy-800 dark:bg-navy-950/85">
          <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-100 text-navy-600 dark:border-navy-700 dark:text-navy-300 lg:hidden"
                  aria-label="Open navigation"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-600 dark:text-gold-400">
                    {titleCase(user.role)} Portal
                  </p>
                  <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">
                    {activeItem?.label || 'Dashboard'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3">
                <ThemeToggle />
                <NotificationBell />
                <Link
                  to={roleHome(user.role)}
                  className="hidden items-center gap-2 rounded-xl border border-navy-100 bg-white px-3 py-2 dark:border-navy-700 dark:bg-navy-900 sm:flex"
                >
                  <Avatar user={user} size="xs" />
                  <span className="max-w-[9rem]">
                    <span className="block truncate text-xs font-semibold text-navy-800 dark:text-navy-100">{user.fullName}</span>
                    <span className="block text-[10px] text-navy-400 dark:text-navy-500">{titleCase(user.role)}</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-navy-100 bg-white text-navy-500 transition hover:border-red-200 hover:text-red-600 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-300 dark:hover:border-red-500/40 dark:hover:text-red-400"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>

        <footer className="mx-auto w-full max-w-7xl px-4 pb-8 text-center text-xs text-navy-300 dark:text-navy-600 sm:px-6 lg:px-8">
          UniMeal · University Digital Meal Card & Information System
        </footer>
      </div>
    </div>
  );
}
