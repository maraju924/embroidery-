const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

/**
 * Formats a number in South Asian grouping (e.g. 150000 -> "1,50,000").
 */
export function formatIndianNumber(value: number): string {
  const safeVal = Number.isFinite(value) ? Math.round(value) : 0;
  const isNegative = safeVal < 0;
  const absStr = Math.abs(safeVal).toString();

  if (absStr.length <= 3) {
    return `${isNegative ? '-' : ''}${absStr}`;
  }

  const lastThree = absStr.slice(-3);
  const rest = absStr.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${isNegative ? '-' : ''}${groupedRest},${lastThree}`;
}

/**
 * Formats Bangladeshi Taka with South Asian grouping (e.g. ৳ 1,50,000).
 */
export function formatTaka(value: number): string {
  const safeVal = Number.isFinite(value) ? Math.round(value) : 0;
  if (safeVal < 0) {
    return `-৳ ${formatIndianNumber(Math.abs(safeVal))}`;
  }
  return `৳ ${formatIndianNumber(safeVal)}`;
}

/**
 * Converts YYYY-MM-DD into DD/MM/YYYY.
 */
export function formatDateBD(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr || '—';
  }
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Extracts YYYY-MM monthKey from YYYY-MM-DD date string.
 */
export function getMonthKeyFromDate(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr.slice(0, 7);
  }
  return getCurrentMonthKey();
}

/**
 * Returns today's date as YYYY-MM-DD in local timezone.
 */
export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns current month as YYYY-MM.
 */
export function getCurrentMonthKey(): string {
  return getTodayIso().slice(0, 7);
}

/**
 * Formats YYYY-MM as readable Bengali Month + Year (e.g. "নভেম্বর 2026").
 */
export function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [yearStr, monthStr] = monthKey.split('-');
  const idx = parseInt(monthStr, 10) - 1;
  const monthName = BENGALI_MONTHS[idx] ?? monthStr;
  return `${monthName} ${yearStr}`;
}

/**
 * Generates recent 12 months plus next month as selectable YYYY-MM options.
 */
export function getMonthOptions(anchorMonthKey?: string): Array<{ value: string; label: string }> {
  const base = anchorMonthKey && /^\d{4}-\d{2}$/.test(anchorMonthKey)
    ? anchorMonthKey
    : getCurrentMonthKey();
  const [baseYear, baseMonth] = base.split('-').map(Number);
  const options: Array<{ value: string; label: string }> = [];

  for (let offset = 1; offset >= -11; offset--) {
    const d = new Date(baseYear, baseMonth - 1 + offset, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const key = `${y}-${m}`;
    options.push({ value: key, label: formatMonthLabel(key) });
  }
  return options;
}
