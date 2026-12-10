import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { api, ApiError } from '../lib/api';
import type { WorkLocation } from '../lib/workLocation';

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  permissions: string[];
  assignedLocationId?: string | null;
  locations?: Array<{ id: string; name: string; type: string; allowsSale: boolean }>;
  mustChangePassword?: boolean;
  workLocation?: WorkLocation | null;
  workLocationConfirmed?: boolean;
}

interface AuthContextType {
  user: User | null;
  login: (identifier: string, password: string) => Promise<void>;
  confirmWorkLocation: (locationId: string | null) => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((next: User | null) => {
    if (next) localStorage.setItem('zantra_user', JSON.stringify(next));
    else localStorage.removeItem('zantra_user');
    setUser(next);
  }, []);

  const fetchUser = async (signal: AbortSignal) => {
    try {
      const profile = await api.getMe(signal);
      if (!signal.aborted) applyUser(profile);
    } catch (error) {
      if (!signal.aborted && error instanceof ApiError && error.status === 401) applyUser(null);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    localStorage.removeItem('zantra_token');
    localStorage.removeItem('zantra_refresh');
    localStorage.removeItem('zantra_user');
    const controller = new AbortController();
    void fetchUser(controller.signal);
    const expired = () => applyUser(null);
    const workLocationRequired = () => setUser((current) => {
      if (!current || current.workLocationConfirmed === false) return current;
      return { ...current, workLocation: null, workLocationConfirmed: false };
    });
    window.addEventListener('zantra-session-expired', expired);
    window.addEventListener('zantra-work-location-required', workLocationRequired);
    return () => {
      controller.abort();
      window.removeEventListener('zantra-session-expired', expired);
      window.removeEventListener('zantra-work-location-required', workLocationRequired);
    };
  }, [applyUser]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    const refreshAccess = () => { if (document.visibilityState === 'visible') void fetchUser(controller.signal); };
    document.addEventListener('visibilitychange', refreshAccess);
    return () => { controller.abort(); document.removeEventListener('visibilitychange', refreshAccess); };
  }, [user?.id]);

  const login = async (identifier: string, password: string) => {
    const data = await api.login(identifier, password);
    applyUser(data.user);
  };

  const logout = async () => {
    await api.logout();
    applyUser(null);
  };

  const confirmWorkLocation = async (locationId: string | null) => {
    const context = await api.confirmWorkLocation(locationId);
    if (context.workLocationConfirmed !== true) throw new Error('O servidor ainda não confirmou o local. Tente novamente.');
    if (user) applyUser({ ...user, ...context });
  };

  return (
    <AuthContext.Provider value={{ user, login, confirmWorkLocation, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
