import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Box,
  Cpu,
  HardDrive,
  Loader2,
  Play,
  PlusCircle,
  ReceiptIndianRupee,
  RefreshCw,
  Server,
  Square,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { eventApi, hostApi, tenantApi, vmApi } from '../services/api';
import StatCard from '../components/StatCard';
import HostCard from '../components/HostCard';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import { extractErrorMessage, formatHours, formatINR, formatRelativeTime } from '../utils/formatters';

export default function Dashboard() {
  const { user, isAdmin } = useAuth();
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [hostData, setHostData] = useState({ hosts: [], summary: {} });
  const [vms, setVms] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [events, setEvents] = useState([]);
  const [bill, setBill] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vmsRes, eventsRes] = await Promise.all([
        vmApi.list(),
        eventApi.list({ limit: 8 }),
      ]);
      setVms(vmsRes || []);
      setEvents(eventsRes || []);

      if (isAdmin) {
        const [hostsRes, tenantsRes] = await Promise.all([hostApi.list(), tenantApi.list()]);
        setHostData(hostsRes);
        setTenants(tenantsRes || []);
      } else if (user?.tenant_id) {
        const billRes = await tenantApi.bill(user.tenant_id);
        setBill(billRes);
      }
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err, 'Failed to load dashboard data.') });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, user?.tenant_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runningVms = vms.filter((v) => v.status === 'Running').length;
  const stoppedVms = vms.filter((v) => v.status === 'Stopped').length;

  const chartData = (hostData.hosts || []).map((h) => ({
    name: h.name,
    'CPU %': h.cpu_utilization_pct,
    'RAM %': h.ram_utilization_pct,
  }));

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
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {isAdmin ? 'Cluster Command Dashboard' : `${user?.tenant_name || 'Tenant'} Dashboard`}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {isAdmin
              ? 'Live overview of physical hosts, multi-tenant VMs, and resource utilization.'
              : 'Monitor your virtual machines, running costs, and recent lifecycle activity.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
          <Link
            to="/vms/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-500"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            Create VM
          </Link>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {isAdmin ? (
        <>
          {/* Admin KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Physical Hosts"
              value={`${hostData.summary?.active_hosts ?? 0} / ${hostData.summary?.total_hosts ?? 4}`}
              subtext={`${hostData.summary?.powered_off_hosts ?? 0} powered off`}
              icon={Server}
              accent="sky"
            />
            <StatCard
              label="Virtual Machines"
              value={vms.length}
              subtext={`${runningVms} running · ${stoppedVms} stopped`}
              icon={Box}
              accent="emerald"
            />
            <StatCard
              label="Cluster vCPU Usage"
              value={`${hostData.summary?.cpu_utilization_pct ?? 0}%`}
              subtext={`${hostData.summary?.used_vcpu ?? 0} / ${hostData.summary?.total_virtual_cpu_limit ?? 96} vCPU allocated`}
              icon={Cpu}
              accent="indigo"
              progress={hostData.summary?.cpu_utilization_pct ?? 0}
            />
            <StatCard
              label="Cluster RAM Usage"
              value={`${hostData.summary?.ram_utilization_pct ?? 0}%`}
              subtext={`${hostData.summary?.used_ram_gb ?? 0} / ${hostData.summary?.total_ram_gb ?? 128} GB · ${tenants.length} tenants`}
              icon={HardDrive}
              accent="cyan"
              progress={hostData.summary?.ram_utilization_pct ?? 0}
            />
          </div>

          {/* Chart + Tenant Summary */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="glass-panel rounded-xl p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">Host Resource Utilization</h2>
                  <p className="text-xs text-slate-400">Allocated vCPU and RAM percentages per host</p>
                </div>
                <Link to="/hosts" className="text-xs font-medium text-sky-400 hover:text-sky-300">
                  Manage Hosts →
                </Link>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={6}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="CPU %" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="RAM %" fill="#818cf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="glass-panel rounded-xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">Tenants</h2>
                <Users className="h-4 w-4 text-slate-400" />
              </div>
              <div className="space-y-2.5">
                {tenants.length === 0 ? (
                  <p className="text-xs text-slate-500">No tenants seeded yet.</p>
                ) : (
                  tenants.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2.5"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-100">{t.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {t.vm_counts?.running ?? 0} running · {t.vm_counts?.total ?? 0} total
                        </p>
                      </div>
                      <Link
                        to={`/billing?tenant=${t.id}`}
                        className="text-xs font-medium text-sky-400 hover:text-sky-300"
                      >
                        Bill
                      </Link>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Four Host Cards */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Physical Host Pool</h2>
              <span className="text-xs text-slate-400">
                16 pCPU → 24 vCPU (1.5× overcommit) · 32 GB RAM (no overcommit)
              </span>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {(hostData.hosts || []).map((host) => (
                <HostCard key={host.id} host={host} />
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Tenant KPI Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="My VMs"
              value={vms.length}
              subtext="Isolated to your tenant"
              icon={Box}
              accent="sky"
            />
            <StatCard
              label="Running VMs"
              value={runningVms}
              subtext="Currently incurring usage charges"
              icon={Play}
              accent="emerald"
            />
            <StatCard
              label="Stopped VMs"
              value={stoppedVms}
              subtext="Zero compute charges while stopped"
              icon={Square}
              accent="amber"
            />
            <StatCard
              label="Current Total Bill"
              value={formatINR(bill?.summary?.total_bill ?? 0)}
              subtext={`${formatHours(bill?.summary?.total_running_hours ?? 0)} total runtime`}
              icon={ReceiptIndianRupee}
              accent="indigo"
            />
          </div>

          {/* Tenant Billing Breakdown & VM Snapshot */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="glass-panel rounded-xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">Billing Breakdown</h2>
                <Link to="/billing" className="text-xs font-medium text-sky-400 hover:text-sky-300">
                  Full Statement →
                </Link>
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3">
                  <span className="text-slate-400">CPU Charges (₹3 / vCPU-hr)</span>
                  <span className="font-mono font-semibold text-sky-300">
                    {formatINR(bill?.summary?.total_cpu_charge ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-4 py-3">
                  <span className="text-slate-400">RAM Charges (₹0.50 / GB-hr)</span>
                  <span className="font-mono font-semibold text-indigo-300">
                    {formatINR(bill?.summary?.total_ram_charge ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
                  <span className="font-medium text-emerald-200">Total Bill (Simulated)</span>
                  <span className="font-mono text-base font-bold text-emerald-300">
                    {formatINR(bill?.summary?.total_bill ?? 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-xl p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">My Virtual Machines</h2>
                <Link to="/vms" className="text-xs font-medium text-sky-400 hover:text-sky-300">
                  Manage VMs →
                </Link>
              </div>
              {vms.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No virtual machines yet. Click &ldquo;Create VM&rdquo; to provision your first instance.
                </p>
              ) : (
                <div className="space-y-2">
                  {vms.slice(0, 5).map((vm) => (
                    <div
                      key={vm.id}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3.5 py-2.5"
                    >
                      <div>
                        <p className="font-mono text-xs font-semibold text-slate-100">{vm.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {vm.vcpu} vCPU · {vm.ram_gb} GB · {vm.os_image}
                        </p>
                      </div>
                      <StatusBadge status={vm.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Recent Activity */}
      <div className="glass-panel rounded-xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">Recent Activity</h2>
          </div>
          <Link to="/activity" className="text-xs font-medium text-sky-400 hover:text-sky-300">
            View All Logs →
          </Link>
        </div>

        {events.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No activity events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="pb-2.5 pr-4">Event</th>
                  <th className="pb-2.5 pr-4">VM</th>
                  {isAdmin && <th className="pb-2.5 pr-4">Tenant</th>}
                  <th className="pb-2.5 pr-4">Host Transition</th>
                  <th className="pb-2.5 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-4">
                      <StatusBadge status={ev.event_type} showDot={false} />
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-200">{ev.vm_name || '—'}</td>
                    {isAdmin && (
                      <td className="py-2.5 pr-4 text-slate-400">{ev.tenant_name || '—'}</td>
                    )}
                    <td className="py-2.5 pr-4 font-mono text-slate-400">
                      {ev.previous_host_name && ev.new_host_name && ev.previous_host_name !== ev.new_host_name
                        ? `${ev.previous_host_name} → ${ev.new_host_name}`
                        : ev.new_host_name || '—'}
                    </td>
                    <td className="py-2.5 text-right text-slate-400">
                      {formatRelativeTime(ev.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
