import { ArrowDownToLine, ArrowUpFromLine, SlidersHorizontal, Trash2, UtensilsCrossed } from 'lucide-react';

export const UNITS = ['kg', 'g', 'litre', 'ml', 'piece', 'tray', 'crate', 'pack', 'box', 'bag', 'bottle'];

export const MOVEMENT_TYPES = {
  in: { label: 'Stock in', tone: 'success', icon: ArrowDownToLine, sign: '+' },
  out: { label: 'Stock out', tone: 'warning', icon: ArrowUpFromLine, sign: '−' },
  adjustment: { label: 'Adjustment', tone: 'info', icon: SlidersHorizontal, sign: '=' },
  waste: { label: 'Waste', tone: 'danger', icon: Trash2, sign: '−' },
  consumption: { label: 'Consumption', tone: 'gold', icon: UtensilsCrossed, sign: '−' },
};

export const ITEM_STATUS = {
  in: { label: 'In stock', tone: 'success' },
  low: { label: 'Low stock', tone: 'warning' },
  out: { label: 'Out of stock', tone: 'danger' },
};

export const PURCHASE_STATUS = {
  pending: { label: 'Pending', tone: 'warning' },
  received: { label: 'Received', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export function movementMeta(type) {
  return MOVEMENT_TYPES[type] || { label: type, tone: 'neutral', icon: SlidersHorizontal, sign: '' };
}

export function todayISO() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kigali',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kigali',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}
