export default function StatCard({
  label,
  value,
  subtext,
  icon: Icon,
  accent = 'sky',
  progress = null,
}) {
  const accents = {
    sky: 'bg-sky-500/10 text-sky-400 border-sky-500/20',
    emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    indigo: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
    rose: 'bg-rose-500/10 text-rose-400 border-rose-500/20',
    cyan: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
  };

  const barColors = {
    sky: 'bg-sky-500',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    indigo: 'bg-indigo-500',
    rose: 'bg-rose-500',
    cyan: 'bg-cyan-500',
  };

  return (
    <div className="glass-panel rounded-xl p-5 transition-colors hover:border-slate-600/80">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-50">{value}</p>
          {subtext && <p className="mt-1 text-xs text-slate-400">{subtext}</p>}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${accents[accent] || accents.sky}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
      {progress !== null && (
        <div className="mt-4">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${barColors[accent] || barColors.sky}`}
              style={{ width: `${Math.min(100, Math.max(0, Number(progress)))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
