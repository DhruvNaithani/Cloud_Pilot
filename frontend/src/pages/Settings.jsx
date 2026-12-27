import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Loader2, Play, Plus, Sliders, Trash2, Users } from 'lucide-react';
import { settingsApi, tenantApi } from '../services/api';
import ToastBanner from '../components/ToastBanner';
import { extractErrorMessage } from '../utils/formatters';

export default function Settings() {
  const [policy, setPolicy] = useState('best_fit');
  const [autoscaling, setAutoscaling] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [newTenantName, setNewTenantName] = useState('');
  const [simCpu, setSimCpu] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [notice, setNotice] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, aRes, tRes] = await Promise.all([
        settingsApi.getPlacement(),
        settingsApi.getAutoscaling(),
        tenantApi.list(),
      ]);
      setPolicy(pRes.policy);
      setAutoscaling(aRes);
      setTenants(tRes || []);
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePolicySave = async (nextPolicy) => {
    setSaving(true);
    setNotice(null);
    try {
      await settingsApi.setPlacement(nextPolicy);
      setPolicy(nextPolicy);
      setNotice({
        type: 'success',
        message: `Cluster placement policy persisted as ${nextPolicy === 'best_fit' ? 'Best-Fit' : 'First-Fit'}.`,
      });
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleAutoscalingSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await settingsApi.setAutoscaling({
        enabled: autoscaling.enabled,
        cpu_threshold_percent: Number(autoscaling.cpu_threshold_percent),
        cooldown_seconds: Number(autoscaling.cooldown_seconds),
        max_vms: Number(autoscaling.max_vms),
      });
      setAutoscaling(res.data);
      setNotice({ type: 'success', message: 'Auto-scaling configuration saved.' });
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    setNotice(null);
    try {
      const payload = simCpu !== '' ? { simulated_cpu_pct: Number(simCpu) } : {};
      const res = await settingsApi.evaluateAutoscaling(payload);
      setNotice({
        type: res.data.scaled ? 'success' : 'success',
        message: res.message,
      });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setEvaluating(false);
    }
  };

  const handleCreateTenant = async (e) => {
    e.preventDefault();
    if (!newTenantName.trim()) return;
    setNotice(null);
    try {
      await tenantApi.create(newTenantName.trim());
      setNewTenantName('');
      setNotice({ type: 'success', message: 'Tenant created.' });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    }
  };

  const handleDeleteTenant = async (tenant) => {
    if (!window.confirm(`Remove tenant "${tenant.name}"? This only works for tenants with no VMs, events, or assigned users.`)) {
      return;
    }
    setDeletingId(tenant.id);
    setNotice(null);
    try {
      const res = await tenantApi.remove(tenant.id);
      setNotice({ type: 'success', message: res.message || `Tenant "${tenant.name}" removed.` });
      await loadAll();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setDeletingId(null);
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">Cluster Policies & Tenants</h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure persistent placement algorithms, simulated auto-scaling guardrails, and tenant groups.
        </p>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Placement Policy */}
      <div className="glass-panel rounded-xl p-6">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-sky-400" />
          <h2 className="text-base font-semibold text-slate-100">VM Placement Algorithm</h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Persisted in PostgreSQL and applied atomically to every subsequent VM creation and restart migration.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {[
            {
              key: 'best_fit',
              title: 'Best-Fit (Default)',
              desc: 'Selects the eligible host minimizing normalized remaining capacity: (remCPU / maxCPU) + (remRAM / maxRAM). Reduces fragmentation.',
            },
            {
              key: 'first_fit',
              title: 'First-Fit',
              desc: 'Selects the first Active host in deterministic name order (host-01 → host-04) that satisfies both vCPU and RAM requests.',
            },
          ].map((item) => {
            const active = policy === item.key;
            return (
              <button
                key={item.key}
                type="button"
                disabled={saving}
                onClick={() => handlePolicySave(item.key)}
                className={`rounded-xl border p-4 text-left transition ${
                  active
                    ? 'border-sky-500 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-100">{item.title}</span>
                  {active && <CheckCircle2 className="h-4 w-4 text-sky-400" />}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{item.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Auto-Scaling Config (Bonus) */}
      {autoscaling && (
        <form onSubmit={handleAutoscalingSave} className="glass-panel rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-violet-400" />
              <h2 className="text-base font-semibold text-slate-100">Simulated Auto-Scaling</h2>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-300">
              <input
                type="checkbox"
                checked={autoscaling.enabled}
                onChange={(e) => setAutoscaling({ ...autoscaling, enabled: e.target.checked })}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-sky-500"
              />
              Enable Auto-Scaling
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">CPU Threshold (%)</label>
              <input
                type="number"
                min={10}
                max={99}
                value={autoscaling.cpu_threshold_percent}
                onChange={(e) =>
                  setAutoscaling({ ...autoscaling, cpu_threshold_percent: e.target.value })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Cooldown (seconds)</label>
              <input
                type="number"
                min={0}
                max={86400}
                value={autoscaling.cooldown_seconds}
                onChange={(e) =>
                  setAutoscaling({ ...autoscaling, cooldown_seconds: e.target.value })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Max Running VMs</label>
              <input
                type="number"
                min={1}
                max={48}
                value={autoscaling.max_vms}
                onChange={(e) => setAutoscaling({ ...autoscaling, max_vms: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={100}
                placeholder="Simulate CPU % (optional)"
                value={simCpu}
                onChange={(e) => setSimCpu(e.target.value)}
                className="w-48 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500"
              />
              <button
                type="button"
                disabled={evaluating}
                onClick={handleEvaluate}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/30 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                {evaluating ? 'Checking...' : 'Evaluate Scale Rule'}
              </button>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              Save Config
            </button>
          </div>
        </form>
      )}

      {/* Tenant Management */}
      <div className="glass-panel rounded-xl p-6">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-emerald-400" />
          <h2 className="text-base font-semibold text-slate-100">Tenants</h2>
        </div>

        <form onSubmit={handleCreateTenant} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={newTenantName}
            onChange={(e) => setNewTenantName(e.target.value)}
            placeholder="New tenant name (e.g. Gamma Research)"
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <Plus className="h-3.5 w-3.5" /> Add Tenant
          </button>
        </form>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tenants.map((t) => {
            const hasVms = (t.vm_counts?.total ?? 0) > 0;
            const isDeleting = deletingId === t.id;
            return (
              <div key={t.id} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-100">{t.name}</p>
                    <p className="mt-1 font-mono text-[10px] text-slate-500">{t.id}</p>
                  </div>
                  <button
                    type="button"
                    disabled={hasVms || isDeleting}
                    onClick={() => handleDeleteTenant(t)}
                    title={hasVms ? 'Cannot remove tenant with VM history' : `Remove ${t.name}`}
                    className="inline-flex shrink-0 items-center justify-center rounded-md border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900 disabled:text-slate-600"
                  >
                    {isDeleting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  {t.vm_counts?.running ?? 0} running · {t.vm_counts?.stopped ?? 0} stopped · {t.vm_counts?.terminated ?? 0} terminated
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
