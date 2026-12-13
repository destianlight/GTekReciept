import type { Period } from './db';

export type PeriodKey = 'month' | 'lastMonth' | 'year' | 'last12' | 'all';

export const PERIOD_LABELS: Record<PeriodKey, string> = {
  month: 'This month',
  lastMonth: 'Last month',
  year: 'This year',
  last12: 'Last 12 months',
  all: 'All time',
};

export const PERIOD_KEYS = Object.keys(PERIOD_LABELS) as PeriodKey[];

/** Local date as YYYY-MM-DD. */
export const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Start inclusive, end exclusive. */
export function periodFor(k: PeriodKey): Period {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (k) {
    case 'month':
      return { from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 1)) };
    case 'lastMonth':
      return { from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 1)) };
    case 'year':
      return { from: iso(new Date(y, 0, 1)), to: iso(new Date(y + 1, 0, 1)) };
    case 'last12':
      return { from: iso(new Date(y, m - 11, 1)), to: iso(new Date(y, m + 1, 1)) };
    default:
      return { from: '0000-01-01', to: '9999-12-31' };
  }
}

/** A period from two picked days, both days included. */
export function customPeriod(fromDay: Date, toDay: Date): Period {
  const [a, b] = fromDay <= toDay ? [fromDay, toDay] : [toDay, fromDay];
  const end = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1);
  return { from: iso(a), to: iso(end) };
}
