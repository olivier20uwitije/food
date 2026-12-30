const DATE_TZ = 'Africa/Kigali';

export function parseServerDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) {
    return new Date(`${value.replace(' ', 'T')}Z`);
  }
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return new Date(`${value}T12:00:00Z`);
  }
  return new Date(value);
}

export function formatDate(value, options = {}) {
  const date = parseServerDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: options.timeZone || DATE_TZ,
    ...options,
  });
}

export function formatDateTime(value) {
  const date = parseServerDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: DATE_TZ,
  });
}

export function formatTime(value) {
  const date = parseServerDate(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: DATE_TZ,
  });
}

export function formatCurrency(amount) {
  return `RWF ${Number(amount || 0).toLocaleString('en-RW', { maximumFractionDigits: 0 })}`;
}

export function todayKigali() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: DATE_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function timeAgo(value) {
  const date = parseServerDate(value);
  if (!date || Number.isNaN(date.getTime())) return '';
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(value);
}

export function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function titleCase(value = '') {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function roleHome(role) {
  if (role === 'admin') return '/admin';
  if (role === 'stock_manager') return '/stock';
  if (role === 'staff') return '/staff';
  return '/student';
}

export function formatNumber(value, options = {}) {
  return Number(value || 0).toLocaleString('en-RW', { maximumFractionDigits: 2, ...options });
}

export function formatCompactCurrency(amount) {
  const value = Number(amount || 0);
  if (Math.abs(value) >= 1_000_000) return `RWF ${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `RWF ${(value / 1_000).toFixed(1)}K`;
  return `RWF ${value.toLocaleString('en-RW', { maximumFractionDigits: 0 })}`;
}

export function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

export function capitalize(value = '') {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (match) => match.toUpperCase());
}
