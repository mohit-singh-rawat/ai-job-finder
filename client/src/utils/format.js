export const fmt = (d) => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' }) : '—');
export const scoreVariant = (s) => (s >= 80 ? 'success' : s >= 65 ? 'primary' : s >= 50 ? 'warning' : 'secondary');
export const csv = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
export const salaryText = (s) => (s?.maximum || s?.minimum
  ? `${s.currency || ''} ${s.minimum?.toLocaleString() || '?'}–${s.maximum?.toLocaleString() || '?'} / ${s.interval || 'yr'}` : 'Salary n/a');