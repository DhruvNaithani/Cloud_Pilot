import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightLeft,
  Loader2,
  Play,
  PlusCircle,
  RefreshCw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { hostApi, tenantApi, vmApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import MigrateModal from '../components/MigrateModal';
import { extractErrorMessage, formatTimestamp } from '../utils/formatters';

export default function VirtualMachines() {
  const { isAdmin } = useAuth();
  const [vms, setVms] = useState([]);
  const [hosts, setHosts] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionVmId, setActionVmId] = useState(null);
  const [migrateVmTarget, setMigrateVmTarget] = useState(null);
  const [migrating, setMigrating] = useState(false);
  const [notice, setNotice] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tenantFilter, setTenantFilter] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const vmList = await vmApi.list({
        status: statusFilter || undefined,
        tenant_id: tenantFilter || undefined,
        search: search || undefined,
      });
      setVms(vmList || []);

      if (isAdmin) {
        const [hostRes, tenantRes] = await Promise.all([hostApi.list(), tenantApi.list()]);
        setHosts(hostRes.hosts || []);
        setTenants(tenantRes || []);
      }
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, statusFilter, tenantFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleLifecycle = async (vm, action) => {
    if (
      action === 'terminate' &&
      !window.confirm(`Terminate VM "${vm.name}"? Terminated VMs cannot be restarted, though billing history is preserved.`)
    ) {
      return;
    }

    setActionVmId(vm.id);
    setNotice(null);
    try {
      let res;
      if (action === 'start') res = await vmApi.start(vm.id);
      if (action === 'stop') res = await vmApi.stop(vm.id);
      if (action === 'terminate') res = await vmApi.terminate(vm.id);
      setNotice({ type: 'success', message: res.message || `VM ${action} succeeded.` });
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setActionVmId(null);
    }
  };

  const handleMigrateConfirm = async (vmId, targetHostId) => {
    setMigrating(true);
    setNotice(null);
    try {
      const res = await vmApi.migrate(vmId, targetHostId);
      setNotice({ type: 'success', message: res.message || 'VM migrated successfully.' });
      setMigrateVmTarget(null);
      await loadData();
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Virtual Machines</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage VM lifecycle, start/stop/terminate instances, {isAdmin ? 'and live migrate across hosts.' : 'isolated to your tenant.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/vms/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Create VM
          </Link>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Search & Filters */}
      <div className="glass-panel flex flex-wrap items-center gap-3 rounded-xl p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search VM name, OS, host..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
        >
          <option value="">All Statuses</option>
          <option value="Running">Running</option>
          <option value="Stopped">Stopped</option>
          <option value="Terminated">Terminated</option>
        </select>

        {isAdmin && (
          <select
            value={tenantFilter}
            onChange={(e) => setTenantFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
          >
            <option value="">All Tenants</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* VM Table */}
      <div className="glass-panel overflow-hidden rounded-xl">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
          </div>
        ) : vms.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm text-slate-400">No virtual machines found.</p>
            <Link
              to="/vms/new"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              <PlusCircle className="h-3.5 w-3.5" /> Provision your first VM
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">VM Name</th>
                  {isAdmin && <th className="px-4 py-3">Tenant</th>}
                  <th className="px-4 py-3">Host</th>
                  <th className="px-4 py-3">Specs</th>
                  <th className="px-4 py-3">OS Image</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {vms.map((vm) => {
                  const busy = actionVmId === vm.id;
                  return (
                    <tr key={vm.id} className="hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <div className="font-mono text-xs font-semibold text-slate-100">{vm.name}</div>
                        <div className="font-mono text-[10px] text-slate-500">{vm.id.slice(0, 8)}</div>
                      </td>
                      {isAdmin && <td className="px-4 py-3 text-slate-300">{vm.tenant_name || '—'}</td>}
                      <td className="px-4 py-3 font-mono text-slate-200">{vm.host_name || '—'}</td>
                      <td className="px-4 py-3 text-slate-300">
                        <span className="font-medium text-sky-300">{vm.vcpu} vCPU</span> ·{' '}
                        <span className="font-medium text-indigo-300">{vm.ram_gb} GB</span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{vm.os_image}</td>
                      <td className="px-4 py-3">
                        <StatusBadge status={vm.status} />
                      </td>
                      <td className="px-4 py-3 text-slate-400">{formatTimestamp(vm.updated_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {vm.status === 'Stopped' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleLifecycle(vm, 'start')}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50"
                            >
                              <Play className="h-3 w-3" /> Start
                            </button>
                          )}

                          {vm.status === 'Running' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleLifecycle(vm, 'stop')}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                            >
                              <Square className="h-3 w-3" /> Stop
                            </button>
                          )}

                          {isAdmin && vm.status === 'Running' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setMigrateVmTarget(vm)}
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20 disabled:opacity-50"
                            >
                              <ArrowRightLeft className="h-3 w-3" /> Migrate
                            </button>
                          )}

                          {vm.status !== 'Terminated' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleLifecycle(vm, 'terminate')}
                              className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                            >
                              <Trash2 className="h-3 w-3" /> Terminate
                            </button>
                          )}

                          {vm.status === 'Terminated' && (
                            <span className="text-[11px] italic text-slate-500">Archived</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <MigrateModal
        vm={migrateVmTarget}
        hosts={hosts}
        onClose={() => setMigrateVmTarget(null)}
        onConfirm={handleMigrateConfirm}
        submitting={migrating}
      />
    </div>
  );
}
