import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import { checkIsAdmin, signInAdmin, type AuthClient, type SignInResult } from '@/lib/adminAuth';

interface AuthContextType {
  isAuthenticated: boolean;
  isAdmin: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<SignInResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const client = supabase as unknown as AuthClient | null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Restore the Supabase session and re-check the admin role with the database.
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const admin = await checkIsAdmin(client).catch(() => false);
      if (!active) return;
      setIsAuthenticated(admin);
      setIsAdmin(admin);
      setIsLoading(false);
    };
    refresh();
    const sub = supabase?.auth.onAuthStateChange(() => {
      setTimeout(refresh, 0);
    });
    return () => {
      active = false;
      sub?.data.subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<SignInResult> => {
    const result = await signInAdmin(client, email, password);
    setIsAuthenticated(result.ok);
    setIsAdmin(result.ok);
    return result;
  };

  const logout = async () => {
    await supabase?.auth.signOut();
    setIsAuthenticated(false);
    setIsAdmin(false);
  };

  return (
    <AuthContext.Provider value={{ isAuthenticated, isAdmin, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
