import { useEffect, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';

export default function MigrateModal({ vm, hosts = [], onClose, onConfirm, submitting = false }) {
  const candidates = hosts.filter((h) => h.id !== vm?.host_id);
  const [targetHostId, setTargetHostId] = useState(candidates[0]?.id || '');

  useEffect(() => {
    setTargetHostId(candidates[0]?.id || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vm?.id]);

  if (!vm) return null;

  const selectedHost = candidates.find((h) => h.id === targetHostId);
  const hasCapacity =
    selectedHost &&
    selectedHost.power_state === 'Active' &&
    selectedHost.free_vcpu >= vm.vcpu &&
    selectedHost.free_ram_gb >= vm.ram_gb;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!targetHostId) return;
    onConfirm(vm.id, targetHostId);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-500/30 bg-indigo-500/15 text-indigo-300">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-100">Live Migrate VM</h3>
              <p className="text-xs text-slate-400">
                <span className="font-mono text-slate-200">{vm.name}</span> ({vm.vcpu} vCPU · {vm.ram_gb} GB RAM)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs text-slate-300">
            Source host: <span className="font-mono font-semibold text-slate-100">{vm.host_name}</span>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Destination Host
            </label>
            <select
              value={targetHostId}
              onChange={(e) => setTargetHostId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
            >
              {candidates.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} — {h.power_state} · {h.free_vcpu} vCPU free · {h.free_ram_gb} GB RAM free
                </option>
              ))}
            </select>
          </div>

          {selectedHost && !hasCapacity && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              {selectedHost.power_state !== 'Active'
                ? `${selectedHost.name} is Powered Off. Backend will reject this migration safely.`
                : `Insufficient capacity on ${selectedHost.name}. Submitting will test atomic rejection without altering resources.`}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !targetHostId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {submitting ? 'Migrating...' : 'Migrate VM'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
