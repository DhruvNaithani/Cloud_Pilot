export function formatINR(amount) {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatHours(hours) {
  const h = Number(hours || 0);
  if (h < 1 && h > 0) {
    const mins = Math.round(h * 60);
    if (mins === 0) return `${Math.round(h * 3600)}s`;
    return `${h.toFixed(3)}h (${mins}m)`;
  }
  return `${h.toFixed(2)}h`;
}

export function formatTimestamp(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
  if (diffSec < 60) return `${Math.max(0, diffSec)}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function shortId(id) {
  if (!id) return '—';
  return String(id).slice(0, 8);
}

export function utilizationColor(pct) {
  const p = Number(pct || 0);
  if (p >= 85) return 'bg-rose-500';
  if (p >= 65) return 'bg-amber-500';
  if (p >= 35) return 'bg-sky-500';
  return 'bg-emerald-500';
}

export function extractErrorMessage(err, fallback = 'Something went wrong.') {
  return (
    err?.response?.data?.error ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}
