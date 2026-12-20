import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  apiRequest,
  clearTokens,
  flushOfflineSyncQueue,
  getAccessToken,
  setActiveTeamHeader,
  storeTokens,
} from '../services/api';
import { registerForPushNotificationsAsync } from '../services/notifications';
import { loadCache, saveCache } from '../services/offlineCache';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  studentNo?: string;
  department?: string;
  phone?: string;
  status: 'PENDING' | 'APPROVED' | 'SUSPENDED';
  memberQrCode: string;
  subTeam: string;
  activityPoints: number;
  role: {
    slug: string;
    name: string;
    level: number;
    badgeColor: string;
    canSwitchTeams: boolean;
  };
  team: { id: string; slug: string; name: string } | null;
  permissions: string[];
}

export interface TeamOption {
  id: string;
  slug: string;
  name: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  availableTeams: TeamOption[];
  selectedTeamId: string | null; // null = ALL (for executives) or user's team
  setSelectedTeamId: (id: string | null) => void;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: { fullName: string; email: string; password: string; studentNo?: string; department?: string }) => Promise<string>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasPerm: (perm: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [availableTeams, setAvailableTeams] = useState<TeamOption[]>([]);
  const [selectedTeamId, setSelectedTeamIdState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const setSelectedTeamId = (id: string | null) => {
    setSelectedTeamIdState(id);
    setActiveTeamHeader(id);
  };

  const refreshProfile = async () => {
    try {
      const data = await apiRequest<{ user: UserProfile; availableTeams: TeamOption[] }>('/auth/me', {
        cacheKey: 'profile_me',
      });
      setUser(data.user);
      setAvailableTeams(data.availableTeams || []);
      await saveCache('digital_id_card', data.user);
      await flushOfflineSyncQueue();
    } catch {
      const cached = await loadCache<UserProfile>('digital_id_card');
      if (cached?.data) setUser(cached.data);
    }
  };

  useEffect(() => {
    (async () => {
      const token = await getAccessToken();
      if (token) {
        await refreshProfile();
      }
      setLoading(false);
    })();
  }, []);

  const login = async (email: string, password: string) => {
    const pushToken = await registerForPushNotificationsAsync();
    const res = await apiRequest<{ accessToken: string; refreshToken: string; user: UserProfile }>(
      '/auth/login',
      {
        method: 'POST',
        body: { email, password, expoPushToken: pushToken ?? undefined },
      }
    );
    await storeTokens(res.accessToken, res.refreshToken);
    setUser(res.user);
    await saveCache('digital_id_card', res.user);
    await refreshProfile();
  };

  const register = async (payload: {
    fullName: string;
    email: string;
    password: string;
    studentNo?: string;
    department?: string;
  }) => {
    const pushToken = await registerForPushNotificationsAsync();
    const res = await apiRequest<{ message: string }>('/auth/register', {
      method: 'POST',
      body: { ...payload, expoPushToken: pushToken ?? undefined },
    });
    return res.message;
  };

  const logout = async () => {
    await clearTokens();
    setUser(null);
    setSelectedTeamId(null);
  };

  const hasPerm = (perm: string) => {
    if (!user) return false;
    if (user.role.level >= 100) return true;
    return user.permissions.includes(perm);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        availableTeams,
        selectedTeamId,
        setSelectedTeamId,
        loading,
        login,
        register,
        logout,
        refreshProfile,
        hasPerm,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
