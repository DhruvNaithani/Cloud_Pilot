import { useCallback, useEffect, useState } from 'react';
import { Flame, Loader2, Minimize2, RefreshCw, Zap } from 'lucide-react';
import { hostApi } from '../services/api';
import HostCard from '../components/HostCard';
import ToastBanner from '../components/ToastBanner';
import { extractErrorMessage, formatTimestamp } from '../utils/formatters';

function heatColor(pct) {
  const p = Number(pct || 0);
  if (p >= 85) return 'bg-rose-500/80 text-white';
  if (p >= 65) return 'bg-amber-500/75 text-slate-950';
  if (p >= 40) return 'bg-sky-500/70 text-white';
  if (p >= 15) return 'bg-emerald-500/60 text-white';
  return 'bg-slate-800/80 text-slate-400';
}

export default function Hosts() {
  const [data, setData] = useState({ hosts: [], summary: {} });
  const [heatmap, setHeatmap] = useState([]);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);
  const [consolidating, setConsolidating] = useState(false);
  const [notice, setNotice] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [hostsRes, heatRes, previewRes] = await Promise.all([
        hostApi.list(),
        hostApi.heatmap(12),
        hostApi.previewConsolidation(),
      ]);
      setData(hostsRes);
      setHeatmap(heatRes || []);
      setPreview(previewRes);
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleTogglePower = async (host) => {
    const nextState = host.power_state === 'Active' ? 'Powered Off' : 'Active';
    setTogglingId(host.id);
    setNotice(null);
    try {
      await hostApi.setPower(host.id, nextState);
      setNotice({ type: 'success', message: `${host.name} set to ${nextState}.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConsolidate = async () => {
    setConsolidating(true);
    setNotice(null);
    try {
      const res = await hostApi.consolidate();
      const d = res.data;
      setNotice({
        type: 'success',
        message: `Consolidation complete: ${d.executed_migrations.length} migration(s), ${d.powered_off_hosts.length} host(s) powered off, ~${d.energy_simulation.kwh_per_day_saved} kWh/day simulated savings.`,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setConsolidating(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Physical Host Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Four simulated physical hosts with CPU overcommit 1.5× (24 vCPU) and strict 32 GB RAM cap.
          </p>
        </div>

        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Host Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(data.hosts || []).map((host) => (
          <HostCard
            key={host.id}
            host={host}
            onTogglePower={handleTogglePower}
            toggling={togglingId === host.id}
          />
        ))}
      </div>

      {/* Host Consolidation Panel (Bonus Feature) */}
      <div className="glass-panel rounded-xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/15 text-cyan-300">
              <Minimize2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Host Consolidation & Energy Simulation
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Packs Running VMs onto fewer hosts using First-Fit Decreasing and powers off idle hosts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConsolidate}
            disabled={consolidating}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-50"
          >
            <Zap className="h-4 w-4" />
            {consolidating ? 'Consolidating...' : 'Run Consolidation'}
          </button>
        </div>

        {preview && (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Planned Migrations</p>
              <p className="mt-1 text-xl font-semibold text-slate-100">
                {preview.summary.planned_migrations}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Active hosts after: {preview.summary.active_hosts_after} / {preview.summary.total_hosts}
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Estimated Energy Saved</p>
              <p className="mt-1 text-xl font-semibold text-emerald-300">
                {preview.summary.energy_simulation.kwh_per_day_saved} kWh/day
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {preview.summary.energy_simulation.watts_saved}W idle power avoided
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">Simulated CO₂ Reduction</p>
              <p className="mt-1 text-xl font-semibold text-cyan-300">
                {preview.summary.energy_simulation.co2_kg_per_day_saved} kg/day
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {preview.summary.energy_simulation.disclaimer}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Host Utilization Heatmap (Bonus Feature) */}
      <div className="glass-panel rounded-xl p-6">
        <div className="mb-4 flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-semibold text-slate-100">Host Utilization Heatmap</h2>
          <span className="text-xs text-slate-400">(Recent snapshot history — CPU% / RAM%)</span>
        </div>

        <div className="space-y-3 overflow-x-auto">
          {heatmap.map((row) => (
            <div key={row.host_id} className="flex items-center gap-3 min-w-[640px]">
              <div className="w-24 shrink-0 font-mono text-xs font-semibold text-slate-200">
                {row.host_name}
              </div>
              <div className="flex flex-1 gap-1.5">
                {row.snapshots.length === 0 ? (
                  <span className="text-xs text-slate-500">No snapshots recorded yet.</span>
                ) : (
                  row.snapshots.map((snap) => {
                    const intensity = Math.max(
                      Number(snap.cpu_utilization_pct),
                      Number(snap.ram_utilization_pct)
                    );
                    return (
                      <div
                        key={snap.id}
                        title={`${row.host_name} @ ${formatTimestamp(snap.recorded_at)} | CPU: ${snap.cpu_utilization_pct}% | RAM: ${snap.ram_utilization_pct}% | State: ${snap.power_state}`}
                        className={`flex h-10 flex-1 flex-col items-center justify-center rounded-md text-[10px] font-mono transition ${heatColor(intensity)}`}
                      >
                        <span>{Math.round(Number(snap.cpu_utilization_pct))}C</span>
                        <span className="opacity-80">{Math.round(Number(snap.ram_utilization_pct))}R</span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
          <span>Intensity:</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-slate-800" /> &lt;15%</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-emerald-500/70" /> 15–39%</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-sky-500/70" /> 40–64%</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-amber-500/75" /> 65–84%</span>
          <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-rose-500/80" /> 85%+</span>
        </div>
      </div>
    </div>
  );
}
