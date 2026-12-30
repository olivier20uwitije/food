import { forwardRef, useEffect, useId, useRef } from 'react';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Inbox, Info, Loader2, Search, X } from 'lucide-react';
import { classNames } from '../utils/format';

const VARIANTS = {
  primary:
    'bg-navy-900 text-white hover:bg-navy-800 active:bg-navy-950 shadow-sm disabled:bg-navy-300 dark:bg-navy-100 dark:text-navy-950 dark:hover:bg-white dark:disabled:bg-navy-700 dark:disabled:text-navy-400',
  gold: 'bg-gold-500 text-navy-950 hover:bg-gold-400 active:bg-gold-600 shadow-sm disabled:bg-gold-200',
  outline:
    'border border-navy-200 bg-white text-navy-800 hover:border-navy-300 hover:bg-navy-50 disabled:text-navy-300 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-200 dark:hover:border-navy-600 dark:hover:bg-navy-800 dark:disabled:text-navy-500',
  ghost: 'text-navy-700 hover:bg-navy-50 active:bg-navy-100 disabled:text-navy-300 dark:text-navy-200 dark:hover:bg-navy-800 dark:active:bg-navy-700 dark:disabled:text-navy-500',
  danger: 'bg-red-600 text-white hover:bg-red-700 active:bg-red-800 disabled:bg-red-300',
  subtle: 'bg-navy-50 text-navy-800 hover:bg-navy-100 disabled:text-navy-300 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700 dark:disabled:text-navy-500',
};

const SIZES = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-sm',
  icon: 'h-10 w-10',
};

export function buttonStyles(variant = 'primary', size = 'md', extra = '') {
  return classNames(
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed',
    VARIANTS[variant] || VARIANTS.primary,
    SIZES[size] || SIZES.md,
    extra
  );
}

export const Button = forwardRef(function Button(
  { variant = 'primary', size = 'md', loading = false, className = '', children, disabled, ...props },
  ref
) {
  return (
    <button
      ref={ref}
      className={buttonStyles(variant, size, className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
});

export function Spinner({ className = 'h-6 w-6' }) {
  return (
    <span role="status" aria-label="Loading">
      <Loader2 className={classNames('animate-spin text-navy-500 dark:text-navy-300', className)} />
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-navy-500 dark:text-navy-300">
      <Spinner className="h-9 w-9" />
      <p className="text-sm font-medium">Loading...</p>
    </div>
  );
}

export function Card({ className = '', children, ...props }) {
  return (
    <section
      className={classNames(
        'rounded-2xl border border-navy-100 bg-white shadow-card dark:border-navy-800 dark:bg-navy-900',
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function CardHeader({ title, description, action, icon: Icon, className = '' }) {
  return (
    <div className={classNames('flex flex-wrap items-start justify-between gap-3 px-5 pt-5', className)}>
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-navy-200">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
        <div>
          <h2 className="text-lg font-semibold text-navy-900 dark:text-white">{title}</h2>
          {description && <p className="mt-1 text-sm text-navy-500 dark:text-navy-400">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function FormField({ label, htmlFor, error, hint, required, children, className = '' }) {
  return (
    <div className={className}>
      {label && (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
          {required && <span className="ml-1 text-red-500">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-navy-400 dark:text-navy-500">{hint}</p>
      )}
    </div>
  );
}

export const Input = forwardRef(function Input({ className = '', invalid = false, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={classNames('field-input', invalid && 'border-red-300 focus:border-red-500 focus:ring-red-500/15', className)}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
});

export const Textarea = forwardRef(function Textarea({ className = '', invalid = false, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={classNames(
        'field-input min-h-[110px] resize-y',
        invalid && 'border-red-300 focus:border-red-500 focus:ring-red-500/15',
        className
      )}
      aria-invalid={invalid || undefined}
      {...props}
    />
  );
});

export const Select = forwardRef(function Select({ className = '', invalid = false, children, ...props }, ref) {
  return (
    <select
      ref={ref}
      className={classNames('field-input appearance-none pr-9', invalid && 'border-red-300', className)}
      aria-invalid={invalid || undefined}
      {...props}
    >
      {children}
    </select>
  );
});

export function Checkbox({ label, description, className = '', ...props }) {
  const id = useId();
  return (
    <label htmlFor={props.id || id} className={classNames('flex cursor-pointer items-start gap-3', className)}>
      <input
        id={props.id || id}
        type="checkbox"
        className="mt-0.5 h-4 w-4 rounded border-navy-300 text-navy-900 accent-navy-900"
        {...props}
      />
      <span>
        <span className="block text-sm font-medium text-navy-800 dark:text-navy-200">{label}</span>
        {description && <span className="block text-xs text-navy-400 dark:text-navy-500">{description}</span>}
      </span>
    </label>
  );
}

const BADGE_TONES = {
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-500/30',
  warning: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30',
  danger: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30',
  info: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-500/30',
  neutral: 'bg-navy-50 text-navy-600 ring-navy-200 dark:bg-navy-800 dark:text-navy-300 dark:ring-navy-700',
  gold: 'bg-gold-50 text-gold-700 ring-gold-200 dark:bg-gold-500/10 dark:text-gold-300 dark:ring-gold-500/30',
};

export function Badge({ tone = 'neutral', children, className = '' }) {
  return (
    <span
      className={classNames(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        BADGE_TONES[tone] || BADGE_TONES.neutral,
        className
      )}
    >
      {children}
    </span>
  );
}

const ALERT_TONES = {
  success: { style: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200', Icon: CheckCircle2 },
  error: { style: 'border-red-200 bg-red-50 text-red-900 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200', Icon: AlertCircle },
  info: { style: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200', Icon: Info },
  warning: { style: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200', Icon: AlertCircle },
};

export function Alert({ tone = 'info', title, children, className = '' }) {
  const config = ALERT_TONES[tone] || ALERT_TONES.info;
  const Icon = config.Icon;
  return (
    <div className={classNames('flex items-start gap-3 rounded-xl border px-4 py-3', config.style, className)} role="alert">
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="text-sm">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-0.5' : ''}>{children}</div>
      </div>
    </div>
  );
}

export function StatCard({ label, value, hint, icon: Icon, tone = 'navy', className = '' }) {
  const tones = {
    navy: 'bg-navy-50 text-navy-700 dark:bg-navy-800 dark:text-navy-200',
    gold: 'bg-gold-50 text-gold-700 dark:bg-gold-500/10 dark:text-gold-300',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
    red: 'bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300',
    sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300',
  };
  return (
    <Card className={classNames('p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-navy-400 dark:text-navy-500">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-navy-900 dark:text-white">{value}</p>
          {hint && <p className="mt-1 text-xs text-navy-400 dark:text-navy-500">{hint}</p>}
        </div>
        {Icon && (
          <span className={classNames('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tones[tone] || tones.navy)}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
      </div>
    </Card>
  );
}

export function PageHeader({ eyebrow, title, description, actions, className = '' }) {
  return (
    <div className={classNames('mb-6 flex flex-wrap items-end justify-between gap-4', className)}>
      <div>
        {eyebrow && (
          <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.18em] text-gold-600">{eyebrow}</p>
        )}
        <h1 className="text-2xl font-semibold text-navy-900 sm:text-3xl dark:text-white">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-navy-500 dark:text-navy-400">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action, className = '' }) {
  return (
    <div className={classNames('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-navy-50 text-navy-400 dark:bg-navy-800 dark:text-navy-400">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-navy-800 dark:text-navy-100">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-navy-400 dark:text-navy-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Pagination({ page = 1, totalPages = 1, onChange, className = '' }) {
  if (totalPages <= 1) return null;
  return (
    <div className={classNames('flex items-center justify-between gap-3 border-t border-navy-50 px-5 py-4 dark:border-navy-800', className)}>
      <p className="text-xs font-medium text-navy-400 dark:text-navy-500">
        Page {page} of {totalPages}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
        >
          Next <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search...', className = '' }) {
  return (
    <div className={classNames('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-300" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="field-input pl-9"
        aria-label={placeholder}
      />
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading = false,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-6 text-navy-600 dark:text-navy-300">{description}</p>
    </Modal>
  );
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      const focusable = panelRef.current?.querySelector(
        'input, select, textarea, button, [href], [tabindex]:not([tabindex="-1"])'
      );
      if (focusable) focusable.focus();
    }, 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  const sizes = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 backdrop-blur-sm sm:items-center">
      <button
        type="button"
        className="fixed inset-0 cursor-default"
        aria-label="Close dialog"
        onClick={onClose}
        tabIndex={-1}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={classNames(
          'relative my-6 w-full rounded-2xl border border-navy-100 bg-white shadow-soft animate-fade-up dark:border-navy-800 dark:bg-navy-900',
          sizes[size] || sizes.md
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-navy-100 px-5 py-4 dark:border-navy-800">
          <div>
            <h2 className="text-lg font-semibold text-navy-900 dark:text-white">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-navy-500 dark:text-navy-400">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-navy-400 transition hover:bg-navy-50 hover:text-navy-700 dark:hover:bg-navy-800 dark:hover:text-navy-100"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-5 scroll-thin">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-navy-100 bg-navy-50/40 px-5 py-4 dark:border-navy-800 dark:bg-navy-950/40">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
