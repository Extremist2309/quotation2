import { format, isValid, parseISO } from 'date-fns';

export function formatDate(date: string | Date | null | undefined, fmt = 'dd MMM yyyy'): string {
  if (!date) return '-';
  const d = typeof date === 'string' ? parseISO(date) : date;
  if (!isValid(d)) return '-';
  return format(d, fmt);
}

export function formatDateTime(date: string | Date | null | undefined): string {
  return formatDate(date, 'dd MMM yyyy, HH:mm');
}

// Normalize quantity to kg
export function normalizeToKg(quantity: number, unit: string): number {
  if (unit === 'gm' || unit === 'g') return quantity / 1000;
  return quantity;
}

// Format number as currency
export function formatCurrency(amount: number, currency = 'INR'): string {
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(amount);
}

// Generate unique local ID for form rows
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

// Debounce helper
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function debounce<T extends (...args: any[]) => any>(fn: T, delay: number): (...args: Parameters<T>) => void {
  let timer: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// Download blob as file
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Status badge class
export function statusBadgeClass(status: string): string {
  switch (status) {
    case 'Draft': return 'badge badge-draft';
    case 'Sent': return 'badge badge-sent';
    case 'Follow-up Pending': return 'badge badge-followup';
    case 'Closed': return 'badge badge-closed';
    default: return 'badge badge-draft';
  }
}

// Truncate text
export function truncate(text: string, len = 40): string {
  return text.length > len ? text.slice(0, len) + '…' : text;
}

// Parse CSV/Excel import data
export function parseQuantityRange(rangeStr: string): { from: number; to: number; unit: string } {
  const lower = rangeStr.trim().toLowerCase();
  const grams = lower.includes('gm') || lower.includes(' g');

  const numbers = lower.match(/[\d.]+/g)?.map(Number) || [0, 0];

  let from = numbers[0] || 0;
  let to = numbers[1] || numbers[0] || 0;

  if (grams) {
    from = from / 1000;
    to = to / 1000;
  }

  return { from, to, unit: 'kg' };
}

export function classNames(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ');
}
