// Pure formatting helpers, shared by every view and unit-tested (tests/format.test.js).

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escape anything that came from the sheet or an API before it goes into HTML. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** 17390 -> "17.39", 82550 -> "1:22.55", 23642 -> "23.642" (TM2 keeps milliseconds). */
export function fmtTime(ms) {
  if (ms == null) return '–';
  const neg = ms < 0;
  let v = Math.abs(ms);
  const digits = v % 10 ? 3 : 2;
  const frac = digits === 3 ? v % 1000 : Math.floor((v % 1000) / 10);
  v = Math.floor(v / 1000);
  const h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60), s = v % 60;
  const sec = `${h || m ? String(s).padStart(2, '0') : s}.${String(frac).padStart(digits, '0')}`;
  const body = h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : m ? `${m}:${sec}` : sec;
  return (neg ? '−' : '') + body;
}

/** A record value: a time, or points on stunt maps. */
export const fmtValue = (v, kind) => (v == null ? '–' : kind === 'score' ? `${v.toLocaleString('en')} pts` : fmtTime(v));

/** Signed difference, e.g. "−6.38" (TAS faster) or "+0.20". */
export const fmtDiff = (ms) => (ms == null ? '–' : ms === 0 ? '±0.00' : (ms > 0 ? '+' : '') + fmtTime(ms));


/** Sums of times: rounded to hundredths, so TM2's milliseconds don't leak into totals. */
export const fmtTotal = (ms) => fmtTime(ms == null ? ms : Math.round(ms / 10) * 10);

export const pct = (x, digits = 1) => (x == null || !isFinite(x) ? '–' : `${(x * 100).toFixed(digits)}%`);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-11-29" -> "29 Nov 2026" */
export function fmtDate(iso) {
  if (!iso) return '–';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Whole days from an ISO date to today (UTC), e.g. for "unbeaten for". */
export const daysSince = (iso, now = Date.now()) => Math.floor((now - Date.parse(iso)) / 864e5);

export const fmtNum = (n, digits = 0) => (n == null ? '–' : Number(n).toLocaleString('en', { minimumFractionDigits: digits, maximumFractionDigits: digits }));
