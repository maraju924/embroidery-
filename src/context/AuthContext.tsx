import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../firebase/config';
import { ensureUserProfile } from '../firebase/services';
import type { UserProfile, UserRole } from '../types';

const DEMO_MODE_STORAGE_KEY = 'embroidery_hisab_demo_mode';
const DEMO_ROLE_STORAGE_KEY = 'embroidery_hisab_demo_role';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  isOwner: boolean;
  authError: string | null;
  clearAuthError: () => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  enterDemoMode: (role?: UserRole) => void;
  switchDemoRole: (role: UserRole) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল দিয়ে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি করা আছে।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
    case 'auth/invalid-email':
      return 'অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/operation-not-allowed':
      return 'Firebase Console-এ Email/Password লগইন চালু করা নেই। Google লগইন অথবা ডেমো মোড ব্যবহার করুন।';
    case 'auth/popup-closed-by-user':
      return 'Google লগইন পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। আবার চেষ্টা করুন।';
    default:
      return err instanceof Error ? err.message : 'লগইন করতে সমস্যা হয়েছে।';
  }
}

function buildDemoUser(role: UserRole): UserProfile {
  return role === 'owner'
    ? {
        uid: 'demo-owner',
        name: 'মাহমুদুল হাসান',
        email: 'owner@embroideryhisab.bd',
        role: 'owner',
        createdAt: new Date().toISOString(),
      }
    : {
        uid: 'demo-manager',
        name: 'তারেক রহমান',
        email: 'manager@embroideryhisab.bd',
        role: 'manager',
        createdAt: new Date().toISOString(),
      };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const enterDemoMode = useCallback((role: UserRole = 'owner') => {
    localStorage.setItem(DEMO_MODE_STORAGE_KEY, '1');
    localStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
    setIsDemoMode(true);
    setUser(buildDemoUser(role));
    setAuthError(null);
    setLoading(false);
  }, []);

  const switchDemoRole = useCallback((role: UserRole) => {
    localStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
    setUser(buildDemoUser(role));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const requestedRole = params.get('role') === 'manager' ? 'manager' : 'owner';
      enterDemoMode(requestedRole);
      return;
    }

    if (localStorage.getItem(DEMO_MODE_STORAGE_KEY) === '1') {
      const savedRole = localStorage.getItem(DEMO_ROLE_STORAGE_KEY) === 'manager' ? 'manager' : 'owner';
      enterDemoMode(savedRole);
      return;
    }

    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        const profile = await ensureUserProfile(
          fbUser.uid,
          fbUser.displayName || '',
          fbUser.email || '',
          fbUser.emailVerified
        );
        setUser(profile);
        setAuthError(null);
      } catch (err) {
        console.error('Profile sync failed:', err);
        setAuthError('প্রোফাইল লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
        setUser(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [enterDemoMode]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    if (!auth) {
      setAuthError('Firebase কনফিগার করা নেই।');
      return;
    }
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const registerWithEmail = useCallback(async (name: string, email: string, password: string) => {
    if (!auth) {
      setAuthError('Firebase কনফিগার করা নেই।');
      return;
    }
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
      }
      const profile = await ensureUserProfile(
        cred.user.uid,
        name.trim(),
        cred.user.email || email.trim(),
        cred.user.emailVerified
      );
      setUser(profile);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    if (!auth || !googleProvider) {
      setAuthError('Firebase কনফিগার করা নেই।');
      return;
    }
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const logout = useCallback(async () => {
    if (isDemoMode) {
      localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
      setIsDemoMode(false);
      setUser(null);
      return;
    }
    if (auth) {
      await signOut(auth);
    }
    setUser(null);
  }, [isDemoMode]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode,
        isOwner: user?.role === 'owner',
        authError,
        clearAuthError: () => setAuthError(null),
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        enterDemoMode,
        switchDemoRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
