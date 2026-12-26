import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { eventApi, tenantApi } from '../services/api';
import StatusBadge from '../components/StatusBadge';
import ToastBanner from '../components/ToastBanner';
import { extractErrorMessage, formatTimestamp } from '../utils/formatters';

const EVENT_TYPES = [
  'VM_CREATED',
  'VM_STARTED',
  'VM_STOPPED',
  'VM_TERMINATED',
  'VM_MIGRATED',
  'VM_RESTART_FAILED',
  'RESOURCE_ALLOCATION_FAILED',
  'HOST_CONSOLIDATED',
  'AUTO_SCALED',
];

export default function ActivityLogs() {
  const { isAdmin } = useAuth();
  const [events, setEvents] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [eventType, setEventType] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const list = await eventApi.list({
        event_type: eventType || undefined,
        tenant_id: tenantId || undefined,
        limit: 150,
      });
      setEvents(list || []);
      if (isAdmin) {
        const tList = await tenantApi.list();
        setTenants(tList || []);
      }
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setLoading(false);
    }
  }, [eventType, tenantId, isAdmin]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Activity & Audit Logs</h1>
          <p className="mt-1 text-sm text-slate-400">
            Persistent, immutable history of provisioning, lifecycle transitions, migrations, and failures.
          </p>
        </div>

        <button
          type="button"
          onClick={loadEvents}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      <div className="glass-panel flex flex-wrap items-center gap-3 rounded-xl p-4">
        <select
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 outline-none focus:border-sky-500"
        >
          <option value="">All Event Types</option>
          {EVENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {t.replace(/_/g, ' ')}
            </option>
          ))}
        </select>

        {isAdmin && (
          <select
            value={tenantId}
            onChange={(e) => setTenantId(e.target.value)}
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

      <div className="glass-panel overflow-hidden rounded-xl">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
          </div>
        ) : events.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500">No matching events found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="px-4 py-3">Timestamp (UTC/Local)</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">VM Name</th>
                  {isAdmin && <th className="px-4 py-3">Tenant</th>}
                  <th className="px-4 py-3">Status Change</th>
                  <th className="px-4 py-3">Host Change</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-900/40">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                      {formatTimestamp(ev.created_at)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ev.event_type} showDot={false} />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-100">{ev.vm_name || '—'}</td>
                    {isAdmin && <td className="px-4 py-3 text-slate-300">{ev.tenant_name || '—'}</td>}
                    <td className="px-4 py-3 text-slate-400">
                      {ev.previous_status || ev.new_status
                        ? `${ev.previous_status || '—'} → ${ev.new_status || '—'}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">
                      {ev.previous_host_name || ev.new_host_name
                        ? ev.previous_host_name && ev.previous_host_name !== ev.new_host_name
                          ? `${ev.previous_host_name} → ${ev.new_host_name || '—'}`
                          : ev.new_host_name || ev.previous_host_name
                        : '—'}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-slate-400" title={ev.metadata?.reason || ''}>
                      {ev.metadata?.reason || (ev.metadata?.policy ? `Policy: ${ev.metadata.policy}` : '—')}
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
