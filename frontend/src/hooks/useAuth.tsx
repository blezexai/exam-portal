'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AuthUser } from '@/types';
import { apiRequest } from '@/services/apiClient';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  registerStudent: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    studentIdCode?: string;
    institution?: string;
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<AuthUser>('/auth/me');
      setUser(res.data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (typeof window !== 'undefined' && res.data.token) {
      window.sessionStorage.setItem('auth_token', res.data.token);
    }
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const registerStudent = useCallback(
    async (payload: {
      name: string;
      email: string;
      phone: string;
      password: string;
      studentIdCode?: string;
      institution?: string;
    }) => {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (typeof window !== 'undefined' && res.data.token) {
        window.sessionStorage.setItem('auth_token', res.data.token);
      }
      setUser(res.data.user);
      return res.data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem('auth_token');
    }
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, login, registerStudent, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
