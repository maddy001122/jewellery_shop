/** Safely extract an array from either a raw array or a paginated `{ data: [...] }` payload. */
export function toArray(value) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.data)) return value.data;
  return [];
}

/** Convert empty-string form fields to null so nullable DB columns (INT/DATE) never fail strict SQL. */
export function cleanPayload(obj) {
  const out = {};
  for (const [key, val] of Object.entries(obj || {})) {
    out[key] = val === '' ? null : val;
  }
  return out;
}

/** Extract a human-readable error message from an Axios/API or runtime error. */
export function getErrorMessage(err, fallback = 'Something went wrong') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  const status = err.response?.status;
  const serverMsg = err.response?.data?.error || err.response?.data?.message;
  if (serverMsg) return serverMsg;
  if (status === 403) return 'You do not have permission to access this resource.';
  if (status === 404) return 'Requested record or endpoint was not found.';
  if (status >= 500) return 'Server error occurred. Please check backend logs or try again.';
  if (err.code === 'ECONNABORTED') return 'Request timed out. Please try again.';
  if (!err.response && err.request) return 'Cannot reach the server. Please verify the backend is running.';
  return err.message || fallback;
}

export const inr = (n) =>
  `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const wt = (n) => `${Number(n || 0).toFixed(3)} g`;

export function fmtDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function normalizePhone(val) {
  return String(val || '').replace(/[\s\-+]/g, '');
}

export function isValidPhone(val, required = false) {
  const cleaned = normalizePhone(val);
  if (!cleaned) return !required;
  return /^[0-9]{10}$/.test(cleaned);
}

export function isValidEmail(val, required = false) {
  const s = String(val || '').trim();
  if (!s) return !required;
  return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s);
}
