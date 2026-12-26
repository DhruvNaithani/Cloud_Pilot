import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function ToastBanner({ notice, onDismiss }) {
  if (!notice) return null;
  const isError = notice.type === 'error';

  return (
    <div
      role="alert"
      className={`mb-5 flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        isError
          ? 'border-rose-500/35 bg-rose-500/10 text-rose-200'
          : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <span>{notice.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="rounded p-0.5 opacity-70 hover:opacity-100"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
