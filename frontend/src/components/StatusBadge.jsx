const STATUS_STYLES = {
  Running: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Stopped: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Terminated: 'bg-slate-500/15 text-slate-400 border-slate-500/30',
  Active: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'Powered Off': 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  VM_CREATED: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  VM_STARTED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  VM_STOPPED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  VM_TERMINATED: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  VM_MIGRATED: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  VM_RESTART_FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  RESOURCE_ALLOCATION_FAILED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  HOST_CONSOLIDATED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  AUTO_SCALED: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
};

const DOT_COLORS = {
  Running: 'bg-emerald-400',
  Active: 'bg-emerald-400',
  Stopped: 'bg-amber-400',
  Terminated: 'bg-slate-500',
  'Powered Off': 'bg-rose-400',
};

export default function StatusBadge({ status, showDot = true, className = '' }) {
  const style = STATUS_STYLES[status] || 'bg-slate-700/40 text-slate-300 border-slate-600/40';
  const dot = DOT_COLORS[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${style} ${className}`}
    >
      {showDot && dot && <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />}
      {String(status || 'Unknown').replace(/_/g, ' ')}
    </span>
  );
}
