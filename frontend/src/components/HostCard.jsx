import { Cpu, HardDrive, Power, Server } from 'lucide-react';
import StatusBadge from './StatusBadge';
import { utilizationColor } from '../utils/formatters';

export default function HostCard({ host, onTogglePower, toggling = false }) {
  const isPoweredOff = host.power_state !== 'Active';

  return (
    <div
      className={`glass-panel rounded-xl p-5 transition-all ${
        isPoweredOff ? 'opacity-75 border-slate-800' : 'hover:border-slate-600/80'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-lg border ${
              isPoweredOff
                ? 'border-rose-500/20 bg-rose-500/10 text-rose-400'
                : 'border-sky-500/20 bg-sky-500/10 text-sky-400'
            }`}
          >
            <Server className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-mono text-sm font-semibold text-slate-100">{host.name}</h3>
            <p className="text-xs text-slate-400">
              {host.running_vm_count} running · {host.assigned_vm_count} assigned VM{host.assigned_vm_count === 1 ? '' : 's'}
            </p>
          </div>
        </div>
        <StatusBadge status={host.power_state} />
      </div>

      {/* CPU Allocation */}
      <div className="mt-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <Cpu className="h-3.5 w-3.5 text-sky-400" />
            vCPU ({host.physical_cpu} cores × {host.cpu_overcommit_ratio} = {host.virtual_cpu_limit} vCPU)
          </span>
          <span className="font-mono text-slate-200">{host.cpu_utilization_pct.toFixed(1)}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-300 ${utilizationColor(host.cpu_utilization_pct)}`}
            style={{ width: `${Math.min(100, host.cpu_utilization_pct)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>Used: <strong className="text-slate-200">{host.used_vcpu}</strong> vCPU</span>
          <span>Free: <strong className="text-emerald-300">{host.free_vcpu}</strong> vCPU</span>
        </div>
      </div>

      {/* RAM Allocation */}
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 text-slate-300">
            <HardDrive className="h-3.5 w-3.5 text-indigo-400" />
            RAM (no overcommit · {host.total_ram_gb} GB)
          </span>
          <span className="font-mono text-slate-200">{host.ram_utilization_pct.toFixed(1)}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-300 ${utilizationColor(host.ram_utilization_pct)}`}
            style={{ width: `${Math.min(100, host.ram_utilization_pct)}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>Used: <strong className="text-slate-200">{host.used_ram_gb}</strong> GB</span>
          <span>Free: <strong className="text-emerald-300">{host.free_ram_gb}</strong> GB</span>
        </div>
      </div>

      {onTogglePower && (
        <div className="mt-5 flex items-center justify-end border-t border-slate-800/80 pt-3">
          <button
            type="button"
            disabled={toggling || (!isPoweredOff && host.running_vm_count > 0)}
            onClick={() => onTogglePower(host)}
            title={
              !isPoweredOff && host.running_vm_count > 0
                ? 'Migrate or stop Running VMs before powering off'
                : isPoweredOff
                  ? 'Power on host'
                  : 'Power off idle host'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Power className="h-3.5 w-3.5" />
            {isPoweredOff ? 'Power On' : 'Power Off'}
          </button>
        </div>
      )}
    </div>
  );
}
