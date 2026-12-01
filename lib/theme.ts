import { useColorScheme } from 'react-native';

export function useTheme() {
  const scheme = useColorScheme();
  const dark = scheme === 'dark';
  return {
    dark,
    bg: dark ? '#0B1120' : '#F8FAFC',
    card: dark ? '#111A2E' : '#FFFFFF',
    text: dark ? '#E2E8F0' : '#0F172A',
    subtext: dark ? '#94A3B8' : '#64748B',
    border: dark ? '#1E293B' : '#E2E8F0',
    primary: '#0F766E',
    primaryLight: '#14B8A6',
    danger: '#DC2626',
    warning: '#D97706',
    success: '#16A34A',
  };
}
