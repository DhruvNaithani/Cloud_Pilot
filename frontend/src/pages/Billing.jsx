import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Clock, Cpu, HardDrive, Loader2, ReceiptIndianRupee, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { tenantApi } from '../services/api';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import { extractErrorMessage, formatHours, formatINR, formatTimestamp } from '../utils/formatters';

export default function Billing() {
  const { user, isAdmin } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tenants, setTenants] = useState([]);
  const [selectedTenantId, setSelectedTenantId] = useState(
    searchParams.get('tenant') || user?.tenant_id || ''
  );
  const [bill, setBill] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    async function loadTenants() {
      if (!isAdmin) {
        setSelectedTenantId(user?.tenant_id || '');
        return;
      }
      try {
        const list = await tenantApi.list();
        setTenants(list || []);
        const fromUrl = searchParams.get('tenant');
        if (fromUrl) {
          setSelectedTenantId(fromUrl);
        } else if (!selectedTenantId && list?.length > 0) {
          setSelectedTenantId(list[0].id);
        }
      } catch (err) {
        setNotice({ type: 'error', message: extractErrorMessage(err) });
      }
    }
    loadTenants();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, user?.tenant_id]);

  const loadBill = useCallback(async () => {
    if (!selectedTenantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setNotice(null);
    try {
      const data = await tenantApi.bill(selectedTenantId);
      setBill(data);
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [selectedTenantId]);

  useEffect(() => {
    loadBill();
  }, [loadBill]);

  const handleTenantChange = (id) => {
    setSelectedTenantId(id);
    setSearchParams({ tenant: id });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Metering & Usage Billing</h1>
          <p className="mt-1 text-sm text-slate-400">
            Calculated strictly from actual UTC Running periods (₹3 / vCPU-hr · ₹0.50 / GB-hr).
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isAdmin && tenants.length > 0 && (
            <select
              value={selectedTenantId}
              onChange={(e) => handleTenantChange(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={loadBill}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Recalculate
          </button>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {loading ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
        </div>
      ) : !bill ? (
        <div className="glass-panel rounded-xl p-12 text-center text-sm text-slate-400">
          Select a tenant to inspect billing details.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total Cost (Simulated)"
              value={formatINR(bill.summary.total_bill)}
              subtext={`Tenant: ${bill.tenant_name}`}
              icon={ReceiptIndianRupee}
              accent="emerald"
            />
            <StatCard
              label="CPU Charges"
              value={formatINR(bill.summary.total_cpu_charge)}
              subtext="₹3.00 per vCPU-hour"
              icon={Cpu}
              accent="sky"
            />
            <StatCard
              label="RAM Charges"
              value={formatINR(bill.summary.total_ram_charge)}
              subtext="₹0.50 per GB-hour"
              icon={HardDrive}
              accent="indigo"
            />
            <StatCard
              label="Total Running Hours"
              value={formatHours(bill.summary.total_running_hours)}
              subtext={`${bill.summary.vm_count} total VM(s) billed`}
              icon={Clock}
              accent="cyan"
            />
          </div>

          <div className="glass-panel overflow-hidden rounded-xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h2 className="text-sm font-semibold text-slate-100">VM-wise Billing Statement</h2>
              <span className="text-[11px] text-slate-400">
                Generated {formatTimestamp(bill.generated_at)}
              </span>
            </div>

            {bill.vms.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500">
                No VMs found for this tenant.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">VM Name</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">vCPU</th>
                      <th className="px-4 py-3">RAM</th>
                      <th className="px-4 py-3">Periods</th>
                      <th className="px-4 py-3">Running Hours</th>
                      <th className="px-4 py-3 text-right">CPU Charge</th>
                      <th className="px-4 py-3 text-right">RAM Charge</th>
                      <th className="px-4 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {bill.vms.map((vm) => (
                      <tr key={vm.vm_id} className="hover:bg-slate-900/40">
                        <td className="px-4 py-3 font-mono font-semibold text-slate-100">
                          {vm.vm_name}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={vm.status} />
                        </td>
                        <td className="px-4 py-3 text-slate-300">{vm.vcpu}</td>
                        <td className="px-4 py-3 text-slate-300">{vm.ram_gb} GB</td>
                        <td className="px-4 py-3 text-slate-400">{vm.period_count}</td>
                        <td className="px-4 py-3 font-mono text-slate-200">
                          {formatHours(vm.running_hours)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-sky-300">
                          {formatINR(vm.cpu_charge)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-indigo-300">
                          {formatINR(vm.ram_charge)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-300">
                          {formatINR(vm.total_charge)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
