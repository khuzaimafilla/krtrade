'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useSession, signIn, signOut } from 'next-auth/react';
import { useRouter, usePathname } from 'next/navigation';
import { UserProfile, TradingStyle, AccountCurrency } from '@/types';
import { setStoredUserProfile } from '@/lib/storage';

// Keep the same AuthContextType interface so all consuming components work unchanged
export interface AuthResult {
  success: boolean;
  message: string;
}

interface AuthContextType {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isGuest: boolean;
  isLoading: boolean;
  // Auth actions
  login: (emailOrUser: string, pass: string) => Promise<AuthResult>;
  loginWithDiscord: () => Promise<void>;
  loginAsGuest: () => void;
  logout: () => Promise<void>;
  updateUser: (profilePartial: Partial<UserProfile>) => Promise<void>;
  deleteAccount: () => Promise<void>;
  // No-op stubs kept for backward compatibility
  register: (data: {
    fullName: string;
    email: string;
    username: string;
    password: string;
    tradingStyle: TradingStyle;
    isAgreedTamak: boolean;
    isAgreedFillaRichest: boolean;
  }) => Promise<AuthResult>;
  verifyOtp: (email: string, token: string) => Promise<boolean>;
  loginWithGoogle: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const PROTECTED_ROUTES = ['/dashboard', '/journal', '/community', '/leaderboard', '/settings', '/profile', '/chart'];
const GUEST_MODE_KEY = 'krtrade_guest_mode';
const GUEST_PROFILE_KEY = 'krtrade_guest_profile';

const DEFAULT_GUEST_PROFILE: UserProfile = {
  id: 'guest',
  fullName: 'Guest Trader',
  email: 'guest@krtrade.local',
  username: 'guest',
  tradingStyle: 'Scalping',
  isAgreedTamak: true,
  isAgreedFillaRichest: true,
  avatarUrl: 'https://api.dicebear.com/7.x/avataaars/svg?seed=krtrade_guest',
  bio: 'Mode Tamu — data jurnal tersimpan lokal di browser ini.',
  initialBalance: 10000,
  accountCurrency: 'USD',
};

function getStoredGuestProfile(): UserProfile {
  if (typeof window === 'undefined') return DEFAULT_GUEST_PROFILE;
  try {
    const raw = localStorage.getItem(GUEST_PROFILE_KEY);
    if (!raw) return DEFAULT_GUEST_PROFILE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_GUEST_PROFILE,
      ...parsed,
      id: 'guest',
      username: 'guest',
    };
  } catch {
    return DEFAULT_GUEST_PROFILE;
  }
}

/**
 * Map a NextAuth session user → KRTrade UserProfile interface
 * This ensures all existing components work without modification.
 */
function sessionToProfile(sessionUser: NonNullable<ReturnType<typeof useSession>['data']>['user']): UserProfile {
  return {
    id: sessionUser.id ?? '',
    fullName: sessionUser.name ?? 'KRTrade Trader',
    email: sessionUser.email ?? '',
    username: sessionUser.username ?? (sessionUser.email?.split('@')[0] ?? 'trader'),
    tradingStyle: (sessionUser.tradingStyle as TradingStyle) ?? 'Scalping',
    isAgreedTamak: true,
    isAgreedFillaRichest: true,
    avatarUrl: sessionUser.image ?? `https://api.dicebear.com/7.x/avataaars/svg?seed=${sessionUser.name}`,
    bio: sessionUser.bio ?? 'Trader aktif KRTrade Platform.',
    initialBalance: sessionUser.initialBalance ?? 10000,
    accountCurrency: (sessionUser.accountCurrency as AccountCurrency) ?? 'USD',
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status, update: updateSession } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  const [guestMode, setGuestMode] = useState(false);
  const [guestProfile, setGuestProfile] = useState<UserProfile>(DEFAULT_GUEST_PROFILE);
  const [guestHydrated, setGuestHydrated] = useState(false);

  // Hydrate guest mode state from localStorage on client mount
  useEffect(() => {
    const isStoredGuest = localStorage.getItem(GUEST_MODE_KEY) === 'true';
    setGuestMode(isStoredGuest);
    if (isStoredGuest) {
      setGuestProfile(getStoredGuestProfile());
    }
    setGuestHydrated(true);
  }, []);

  const isDiscordAuthenticated = status === 'authenticated' && Boolean(session?.user?.id);
  const isGuest = !isDiscordAuthenticated && guestMode;
  const isLoading = status === 'loading' || !guestHydrated;
  const isAuthenticated = isDiscordAuthenticated || isGuest;

  // Clear stale guest flag automatically when real Discord session is active
  useEffect(() => {
    if (isDiscordAuthenticated && guestMode) {
      localStorage.removeItem(GUEST_MODE_KEY);
      setGuestMode(false);
    }
  }, [isDiscordAuthenticated, guestMode]);

  const sessionUser = session?.user;
  const user = useMemo(() => {
    if (isDiscordAuthenticated && sessionUser) {
      return sessionToProfile(sessionUser);
    }
    if (isGuest) {
      return guestProfile;
    }
    return null;
  }, [
    isDiscordAuthenticated,
    isGuest,
    guestProfile,
    sessionUser?.id,
    sessionUser?.name,
    sessionUser?.email,
    sessionUser?.image,
    sessionUser?.username,
    sessionUser?.tradingStyle,
    sessionUser?.bio,
    sessionUser?.initialBalance,
    sessionUser?.accountCurrency,
  ]);

  // Sync user profile to localStorage for offline access & backward compat
  useEffect(() => {
    if (user && !isGuest) {
      setStoredUserProfile(user);
      localStorage.setItem('krtrade_is_authenticated', 'true');
    } else if (!isLoading && !isAuthenticated) {
      localStorage.removeItem('krtrade_is_authenticated');
    }
  }, [user, isGuest, isLoading, isAuthenticated]);

  // Route Guard
  useEffect(() => {
    if (!isLoading) {
      if (!isAuthenticated && PROTECTED_ROUTES.some((route) => pathname.startsWith(route))) {
        router.push('/auth');
      }
      // Redirect to onboarding only for real Discord users who haven't completed onboarding
      if (isDiscordAuthenticated && session?.user?.isOnboarded === false && pathname !== '/onboarding') {
        router.push('/onboarding');
      }
    }
  }, [isAuthenticated, isDiscordAuthenticated, isLoading, pathname, router, session?.user?.isOnboarded]);

  // ── Auth Actions ─────────────────────────────────────────────────────────

  const loginWithDiscord = async () => {
    localStorage.removeItem(GUEST_MODE_KEY);
    setGuestMode(false);
    await signIn('discord', { callbackUrl: '/dashboard' });
  };

  const loginAsGuest = () => {
    localStorage.setItem(GUEST_MODE_KEY, 'true');
    const stored = getStoredGuestProfile();
    setGuestProfile(stored);
    setGuestMode(true);
    router.push('/dashboard');
  };

  const logout = async () => {
    localStorage.removeItem('krtrade_is_authenticated');
    localStorage.removeItem('krtrade_user_profile');
    if (isGuest) {
      localStorage.removeItem(GUEST_MODE_KEY);
      setGuestMode(false);
      router.push('/auth');
      return;
    }
    await signOut({ callbackUrl: '/auth' });
  };

  const updateUser = async (profilePartial: Partial<UserProfile>) => {
    if (!user) return;
    if (isGuest) {
      const updatedGuest: UserProfile = {
        ...guestProfile,
        ...(profilePartial.bio !== undefined && { bio: profilePartial.bio }),
        ...(profilePartial.initialBalance !== undefined && { initialBalance: profilePartial.initialBalance }),
        ...(profilePartial.accountCurrency !== undefined && { accountCurrency: profilePartial.accountCurrency }),
        ...(profilePartial.tradingStyle !== undefined && { tradingStyle: profilePartial.tradingStyle }),
        id: 'guest',
        username: 'guest',
      };
      setGuestProfile(updatedGuest);
      localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(updatedGuest));
      return;
    }
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: profilePartial.username,
          tradingStyle: profilePartial.tradingStyle,
          initialBalance: profilePartial.initialBalance,
          accountCurrency: profilePartial.accountCurrency,
          bio: profilePartial.bio,
          name: profilePartial.fullName,
        }),
      });
      if (res.ok) {
        // Force NextAuth session refresh so components re-render with updated data
        await updateSession();
      }
    } catch (err) {
      console.error('updateUser failed:', err);
    }
  };

  const deleteAccount = async () => {
    if (isGuest) {
      await logout();
      return;
    }
    try {
      const response = await fetch('/api/profile/delete', {
        method: 'DELETE',
      });
      if (response.ok) {
        localStorage.removeItem('krtrade_user_profile');
        localStorage.removeItem('krtrade_is_authenticated');
        // Let signOut handle the redirect and cookie cleanup
        await signOut({ callbackUrl: '/welcome' });
      } else {
        throw new Error('Failed to delete account');
      }
    } catch (err) {
      console.error('deleteAccount err:', err);
      throw err;
    }
  };

  // ── Legacy stubs (kept for backward compat) ──────────────────────────────

  const login = async (_emailOrUser: string, _pass: string): Promise<AuthResult> => {
    await loginWithDiscord();
    return { success: true, message: 'Mengalihkan ke Discord...' };
  };

  const register = async (_data: {
    fullName: string; email: string; username: string; password: string;
    tradingStyle: TradingStyle; isAgreedTamak: boolean; isAgreedFillaRichest: boolean;
  }): Promise<AuthResult> => {
    await loginWithDiscord();
    return { success: true, message: 'Mengalihkan ke Discord...' };
  };

  const verifyOtp = async (_email: string, _token: string): Promise<boolean> => true;

  const loginWithGoogle = async () => {
    await loginWithDiscord();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isGuest,
        isLoading,
        login,
        loginWithDiscord,
        loginAsGuest,
        logout,
        updateUser,
        deleteAccount,
        register,
        verifyOtp,
        loginWithGoogle,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
