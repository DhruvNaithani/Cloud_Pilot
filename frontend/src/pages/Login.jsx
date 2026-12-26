import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, Cloud, Lock, Mail, Server, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { user, signIn, isConfigured, authError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err?.message || 'Invalid email or password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-12 grid-backdrop">
      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 shadow-2xl backdrop-blur-xl md:grid-cols-2">
        {/* Left Branding Panel */}
        <div className="flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-950 to-indigo-950/60 p-8 border-b md:border-b-0 md:border-r border-slate-800">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-sky-500/20">
                <Cloud className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-white">CloudPilot</h1>
                <p className="text-xs font-medium uppercase tracking-widest text-sky-400">
                  NimbusLab Mini IaaS
                </p>
              </div>
            </div>

            <h2 className="mt-8 text-2xl font-semibold leading-snug text-slate-100">
              Simulated Cloud Infrastructure Control Console
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Provision virtual machines across four physical hosts with atomic capacity checks,
              Best-Fit & First-Fit placement, live migration, strict multi-tenant isolation, and
              event-sourced billing.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 border-t border-slate-800/80 pt-6 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-sky-400" />
              <span>4 Hosts · 16 pCPU → 24 vCPU (1.5×) · 32 GB RAM</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Supabase Auth + PostgreSQL RLS & Atomic Locking</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="p-8 flex flex-col justify-center">
          <h3 className="text-lg font-semibold text-white">Sign in to console</h3>
          <p className="mt-1 text-xs text-slate-400">
            Authenticate with your Supabase Admin or Tenant account.
          </p>

          {!isConfigured && (
            <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <p className="font-semibold">Supabase environment not configured yet</p>
                  <p className="mt-1 text-amber-200/80">
                    Copy <code className="rounded bg-slate-950/60 px-1">frontend/.env.example</code> to{' '}
                    <code className="rounded bg-slate-950/60 px-1">frontend/.env</code> and enter{' '}
                    <code className="rounded bg-slate-950/60 px-1">VITE_SUPABASE_URL</code> and{' '}
                    <code className="rounded bg-slate-950/60 px-1">VITE_SUPABASE_PUBLISHABLE_KEY</code>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {(error || authError) && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error || authError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="email">
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-sky-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-slate-100 placeholder-slate-500 outline-none transition focus:border-sky-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full rounded-lg bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:from-sky-400 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-[11px] text-slate-500">
            ABES Cloud Hackathon 2026 · Problem 1 · Simulation Console
          </p>
        </div>
      </div>
    </div>
  );
}
