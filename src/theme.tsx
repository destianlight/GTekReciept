import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';

export type ThemeMode = 'system' | 'light' | 'dark';

export type Palette = {
  bg: string;
  card: string;
  cardAlt: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  accent: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  chart: string[];
};

const light: Palette = {
  bg: '#F2F5F7',
  card: '#FFFFFF',
  cardAlt: '#F7F9FA',
  text: '#121A24',
  muted: '#677485',
  border: '#E1E6EB',
  primary: '#0E9F77',
  primarySoft: '#DDF5EC',
  primaryText: '#FFFFFF',
  accent: '#3B82F6',
  danger: '#D93A3A',
  dangerSoft: '#FBE4E4',
  overlay: 'rgba(8, 12, 18, 0.45)',
  chart: ['#0E9F77', '#3B82F6', '#F59E0B', '#8B5CF6', '#EF4444', '#14B8A6', '#EAB308', '#06B6D4', '#EC4899', '#94A3B8'],
};

const dark: Palette = {
  bg: '#0B0F14',
  card: '#151B23',
  cardAlt: '#1B232D',
  text: '#E9EEF3',
  muted: '#8B97A6',
  border: '#24303C',
  primary: '#34D399',
  primarySoft: '#123A2E',
  primaryText: '#04241A',
  accent: '#60A5FA',
  danger: '#F87171',
  dangerSoft: '#3A1A1C',
  overlay: 'rgba(0, 0, 0, 0.6)',
  chart: ['#34D399', '#60A5FA', '#FBBF24', '#A78BFA', '#F87171', '#2DD4BF', '#FACC15', '#22D3EE', '#F472B6', '#94A3B8'],
};

function makeStyles(c: Palette, isDark: boolean) {
  const shadow = isDark
    ? {}
    : Platform.select({
        android: { elevation: 1.5 },
        default: { shadowColor: '#0B1A2A', shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
      });
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    pad: { padding: 16, paddingBottom: 32 },
    card: {
      backgroundColor: c.card,
      borderRadius: 16,
      padding: 16,
      marginBottom: 12,
      borderWidth: isDark ? 1 : 0,
      borderColor: c.border,
      ...shadow,
    },
    title: { fontSize: 16, fontWeight: '600', color: c.text },
    h1: { fontSize: 22, fontWeight: '700', color: c.text },
    h2: { fontSize: 15, fontWeight: '700', color: c.text, marginBottom: 10 },
    text: { color: c.text, fontSize: 15 },
    muted: { color: c.muted, fontSize: 13 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    button: {
      borderRadius: 14,
      paddingVertical: 14,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      marginVertical: 5,
    },
    buttonText: { fontSize: 15, fontWeight: '700' },
    label: { fontSize: 12, fontWeight: '600', color: c.muted, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
    input: {
      backgroundColor: c.cardAlt,
      borderWidth: 1,
      borderColor: c.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
      fontSize: 15,
      color: c.text,
    },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
      backgroundColor: c.card,
      marginRight: 8,
      marginBottom: 8,
    },
    chipOn: { backgroundColor: c.primary, borderColor: c.primary },
    iconBubble: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: c.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 12,
    },
    badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, backgroundColor: c.primarySoft, overflow: 'hidden' },
    badgeText: { fontSize: 11, fontWeight: '700', color: c.primary },
  });
}

export type Styles = ReturnType<typeof makeStyles>;

type ThemeValue = {
  colors: Palette;
  styles: Styles;
  dark: boolean;
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);
const MODE_KEY = 'theme_mode';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    SecureStore.getItemAsync(MODE_KEY).then((m) => {
      if (m === 'light' || m === 'dark' || m === 'system') setModeState(m);
    });
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    void SecureStore.setItemAsync(MODE_KEY, m);
  }, []);

  const isDark = mode === 'dark' || (mode === 'system' && system === 'dark');

  const value = useMemo<ThemeValue>(() => {
    const colors = isDark ? dark : light;
    return { colors, styles: makeStyles(colors, isDark), dark: isDark, mode, setMode };
  }, [isDark, mode, setMode]);

  useEffect(() => {
    // Root view colour behind screens and the Android navigation bar area.
    void SystemUI.setBackgroundColorAsync(value.colors.bg);
  }, [value.colors.bg]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme must be used inside ThemeProvider');
  return t;
}
