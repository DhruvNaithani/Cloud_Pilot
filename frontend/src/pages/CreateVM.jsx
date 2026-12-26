import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Cpu, HardDrive, Loader2, Server, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { settingsApi, tenantApi, vmApi } from '../services/api';
import ToastBanner from '../components/ToastBanner';
import { extractErrorMessage, formatINR } from '../utils/formatters';

export default function CreateVM() {
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();

  const [osImages, setOsImages] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [policyInfo, setPolicyInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState(null);

  const [name, setName] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [vcpu, setVcpu] = useState(2);
  const [ramGb, setRamGb] = useState(4);
  const [osImage, setOsImage] = useState('');

  // Bonus AI Sizing Advisor
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAdvice, setAiAdvice] = useState(null);

  useEffect(() => {
    async function init() {
      try {
        const [images, policy] = await Promise.all([
          vmApi.osImages(),
          settingsApi.getPlacement(),
        ]);
        setOsImages(images || []);
        setPolicyInfo(policy);
        if (images?.length > 0) setOsImage(images[0].name);

        if (isAdmin) {
          const tList = await tenantApi.list();
          setTenants(tList || []);
          if (tList?.length > 0) setTenantId(tList[0].id);
        } else {
          setTenantId(user?.tenant_id || '');
        }
      } catch (err) {
        setNotice({ type: 'error', message: extractErrorMessage(err) });
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [isAdmin, user?.tenant_id]);

  const hourlyCpu = Number(vcpu) * 3;
  const hourlyRam = Number(ramGb) * 0.5;
  const hourlyTotal = hourlyCpu + hourlyRam;

  const handleRecommend = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setNotice(null);
    try {
      const rec = await vmApi.recommend(aiPrompt);
      setAiAdvice(rec);
      setName(rec.suggested_name);
      setVcpu(rec.vcpu);
      setRamGb(rec.ram_gb);
      setOsImage(rec.os_image);
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const payload = {
        name: name.trim(),
        vcpu: Number(vcpu),
        ram_gb: Number(ramGb),
        os_image: osImage,
        ...(isAdmin ? { tenant_id: tenantId } : {}),
      };
      const res = await vmApi.create(payload);
      setNotice({
        type: 'success',
        message: `${res.message} (Policy: ${res.data.placement_policy.replace('_', '-')})`,
      });
      setTimeout(() => navigate('/vms'), 900);
    } catch (err) {
      setNotice({ type: 'error', message: extractErrorMessage(err) });
    } finally {
      setSubmitting(false);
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
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/vms')}
          className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Provision Virtual Machine</h1>
          <p className="text-sm text-slate-400">
            Active placement policy:{' '}
            <span className="font-mono font-semibold text-sky-300">
              {policyInfo?.policy === 'first_fit' ? 'First-Fit' : 'Best-Fit'}
            </span>
          </p>
        </div>
      </div>

      <ToastBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Bonus: Plain-English VM Sizing Advisor */}
      <div className="glass-panel rounded-xl border border-indigo-500/25 p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-indigo-300">
          <Sparkles className="h-4 w-4" />
          Smart VM Configuration Assistant (Optional)
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Describe your workload in plain English to auto-fill a recommended VM size (validated by backend placement).
        </p>
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder='e.g. "A Linux machine for a Python lab of 40 students"'
            className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            disabled={aiLoading || aiPrompt.trim().length < 4}
            onClick={handleRecommend}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {aiLoading ? 'Analyzing...' : 'Suggest Size'}
          </button>
        </div>
        {aiAdvice && (
          <p className="mt-2.5 rounded-lg border border-indigo-500/20 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-200">
            {aiAdvice.rationale}
          </p>
        )}
      </div>

      {/* Main Creation Form */}
      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="glass-panel space-y-5 rounded-xl p-6 lg:col-span-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="vm-name">
              VM Name
            </label>
            <input
              id="vm-name"
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="web-server-01"
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-sky-500"
            />
          </div>

          {isAdmin && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="tenant">
                Tenant
              </label>
              <select
                id="tenant"
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-500"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300" htmlFor="vcpu">
                <Cpu className="h-3.5 w-3.5 text-sky-400" />
                vCPU (max 24 / host)
              </label>
              <input
                id="vcpu"
                type="number"
                step={1}
                required
                value={vcpu}
                onChange={(e) => setVcpu(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-500"
              />
              {Number(vcpu) > 24 && (
                <p className="mt-1 text-[11px] text-rose-400">
                  Exceeds max host capacity (24 vCPU). Request will be rejected by the backend.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300" htmlFor="ram">
                <HardDrive className="h-3.5 w-3.5 text-indigo-400" />
                RAM GB (max 32 / host)
              </label>
              <input
                id="ram"
                type="number"
                step={1}
                required
                value={ramGb}
                onChange={(e) => setRamGb(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-500"
              />
              {Number(ramGb) > 32 && (
                <p className="mt-1 text-[11px] text-rose-400">
                  Exceeds max host capacity (32 GB RAM). Request will be rejected by the backend.
                </p>
              )}
            </div>
          </div>

          {/* OS Image Catalogue */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              OS Image Catalogue (Simulated)
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {osImages.map((img) => {
                const selected = osImage === img.name;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setOsImage(img.name)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? 'border-sky-500 bg-sky-500/15'
                        : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-100">{img.name}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {img.family}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{img.version}</p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Min: {img.min_vcpu} vCPU · {img.min_ram_gb} GB RAM
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Cost & Placement Summary */}
        <div className="space-y-4">
          <div className="glass-panel rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Server className="h-4 w-4 text-sky-400" />
              Estimated Usage Rate
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-400">
                <span>CPU ({vcpu} × ₹3.00/h)</span>
                <span className="font-mono text-slate-200">{formatINR(hourlyCpu)}/hr</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>RAM ({ramGb} × ₹0.50/h)</span>
                <span className="font-mono text-slate-200">{formatINR(hourlyRam)}/hr</span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2 text-sm font-semibold">
                <span className="text-slate-100">Total Hourly</span>
                <span className="font-mono text-emerald-300">{formatINR(hourlyTotal)}/hr</span>
              </div>
            </div>

            <p className="text-[11px] text-slate-500">
              Charges apply strictly while the VM is in the <strong className="text-slate-300">Running</strong> state. Simulated currency only.
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:from-sky-400 hover:to-indigo-500 disabled:opacity-50"
            >
              {submitting ? 'Allocating host...' : 'Provision VM'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
