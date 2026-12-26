import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseFrontendConfigured, supabase } from '../utils/supabase';
import { authApi } from '../services/api';
import { extractErrorMessage } from '../utils/formatters';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [systemInfo, setSystemInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadBackendProfile = useCallback(async () => {
    try {
      setAuthError(null);
      const data = await authApi.me();
      setUser(data.user);
      setSystemInfo(data.system);
    } catch (err) {
      setUser(null);
      setAuthError(extractErrorMessage(err, 'Failed to verify user profile with backend API.'));
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseFrontendConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data: { session: initialSession } }) => {
      if (!mounted) return;
      setSession(initialSession);
      if (initialSession) {
        await loadBackendProfile();
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession) {
        setLoading(true);
        await loadBackendProfile();
        if (mounted) setLoading(false);
      } else {
        setUser(null);
        setSystemInfo(null);
        setAuthError(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadBackendProfile]);

  const signIn = async (email, password) => {
    if (!supabase) {
      throw new Error(
        'Supabase is not configured. Create frontend/.env from frontend/.env.example.'
      );
    }
    setAuthError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw error;
    }
    return data;
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setSystemInfo(null);
    setAuthError(null);
  };

  const value = {
    session,
    user,
    systemInfo,
    loading,
    authError,
    isConfigured: isSupabaseFrontendConfigured,
    isAdmin: user?.role === 'admin',
    signIn,
    signOut,
    refreshProfile: loadBackendProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
