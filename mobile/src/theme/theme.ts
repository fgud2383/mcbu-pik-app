import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'SYSTEM' | 'DARK' | 'LIGHT';

// MCBÜ Proje ve İnovasyon Kulübü Logo Renk Paleti (Tek yerden kolayca güncellenebilir)
export const BRAND_COLORS = {
  primary: '#2563EB',      // Kulüp logosu ana kobalt mavi
  primaryDark: '#1D4ED8',  // Koyu kurumsal mavi
  primaryGlow: '#60A5FA',  // Karanlık mod neon mavi vurgu
  success: '#10B981',
  warning: '#F59E0B',
  danger: '#EF4444',
  purple: '#7C3AED',
};

export interface AppPalette {
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  card: string;
  cardBorder: string;
  text: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  success: string;
  warning: string;
  danger: string;
  tabBar: string;
  inputBg: string;
}

export const DARK_PALETTE: AppPalette = {
  mode: 'dark',
  bg: '#09090B',
  surface: '#0F172A',
  card: 'rgba(15, 23, 42, 0.86)',
  cardBorder: 'rgba(37, 99, 235, 0.28)',
  text: '#F8FAFC',
  textMuted: '#94A3B8',
  primary: BRAND_COLORS.primaryGlow,
  primarySoft: 'rgba(37, 99, 235, 0.18)',
  success: BRAND_COLORS.success,
  warning: BRAND_COLORS.warning,
  danger: BRAND_COLORS.danger,
  tabBar: '#0B1120',
  inputBg: '#111827',
};

export const LIGHT_PALETTE: AppPalette = {
  mode: 'light',
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  card: '#FFFFFF',
  cardBorder: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  primary: BRAND_COLORS.primaryDark,
  primarySoft: 'rgba(29, 78, 216, 0.10)',
  success: '#059669',
  warning: '#D97706',
  danger: '#DC2626',
  tabBar: '#FFFFFF',
  inputBg: '#F1F5F9',
};

interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  palette: AppPalette;
  isDark: boolean;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_STORAGE_KEY = 'mcbu_pik_theme_mode';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>('SYSTEM');

  useEffect(() => {
    AsyncStorage.getItem(THEME_STORAGE_KEY).then((saved) => {
      if (saved === 'DARK' || saved === 'LIGHT' || saved === 'SYSTEM') {
        setThemeModeState(saved);
      }
    });
  }, []);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    AsyncStorage.setItem(THEME_STORAGE_KEY, mode).catch(() => {});
  };

  const isDark = themeMode === 'DARK' || (themeMode === 'SYSTEM' && systemScheme !== 'light');
  const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;

  const toggleTheme = () => {
    setThemeMode(isDark ? 'LIGHT' : 'DARK');
  };

  const value = useMemo(
    () => ({ themeMode, setThemeMode, toggleTheme, palette, isDark }),
    [themeMode, palette, isDark]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
