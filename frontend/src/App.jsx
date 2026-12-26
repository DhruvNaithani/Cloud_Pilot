import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Hosts from './pages/Hosts';
import VirtualMachines from './pages/VirtualMachines';
import CreateVM from './pages/CreateVM';
import Billing from './pages/Billing';
import ActivityLogs from './pages/ActivityLogs';
import Settings from './pages/Settings';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route
            element={
              <ProtectedRoute>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route
              path="/hosts"
              element={
                <ProtectedRoute adminOnly>
                  <Hosts />
                </ProtectedRoute>
              }
            />
            <Route path="/vms" element={<VirtualMachines />} />
            <Route path="/vms/new" element={<CreateVM />} />
            <Route path="/billing" element={<Billing />} />
            <Route path="/activity" element={<ActivityLogs />} />
            <Route
              path="/settings"
              element={
                <ProtectedRoute adminOnly>
                  <Settings />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
