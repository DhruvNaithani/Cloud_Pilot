import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  Box,
  Cloud,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  ReceiptIndianRupee,
  Server,
  Shield,
  Sliders,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout() {
  const { user, isAdmin, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    ...(isAdmin ? [{ to: '/hosts', label: 'Physical Hosts', icon: Server }] : []),
    { to: '/vms', label: 'Virtual Machines', icon: Box },
    { to: '/vms/new', label: 'Create VM', icon: PlusCircle },
    { to: '/billing', label: 'Billing & Usage', icon: ReceiptIndianRupee },
    { to: '/activity', label: 'Activity Logs', icon: Activity },
    ...(isAdmin ? [{ to: '/settings', label: 'Cluster Policies', icon: Sliders }] : []),
  ];

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const renderLinks = (onClick = undefined) => (
    <nav className="mt-6 flex-1 space-y-1 px-3">
      {navItems.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onClick}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              isActive
                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                : 'text-slate-400 border border-transparent hover:bg-slate-900 hover:text-slate-100'
            }`
          }
        >
          <Icon className="h-4 w-4 shrink-0" />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 grid-backdrop">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-slate-950/95 transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 shadow-lg shadow-sky-500/20">
              <Cloud className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">CloudPilot</div>
              <div className="text-[10px] font-medium uppercase tracking-widest text-sky-400">
                Mini IaaS Console
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-900 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {renderLinks(() => setSidebarOpen(false))}

        {/* Simulated Disclaimer + User Card */}
        <div className="border-t border-slate-800/80 p-4 space-y-3">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-400">
            Simulated cloud environment. No real VMs or charges are generated.
          </div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-sky-300">
              {isAdmin ? <Shield className="h-4 w-4" /> : <User className="h-4 w-4" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-slate-100">{user?.full_name}</p>
              <p className="truncate text-[11px] text-slate-400">
                {isAdmin ? 'Administrator' : user?.tenant_name || 'Tenant'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-800/80 bg-slate-950/80 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-900 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span>Region:</span>
              <span className="font-mono text-slate-200">abes-sim-1</span>
              <span className="text-slate-700">|</span>
              <span>Rates: ₹3/vCPU-h · ₹0.50/GB-h</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
                isAdmin
                  ? 'border-indigo-500/30 bg-indigo-500/15 text-indigo-300'
                  : 'border-sky-500/30 bg-sky-500/15 text-sky-300'
              }`}
            >
              {isAdmin ? 'Admin Role' : `Tenant: ${user?.tenant_name || 'Member'}`}
            </span>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
