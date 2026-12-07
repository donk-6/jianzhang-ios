import { useColorScheme } from 'react-native';

export interface Theme {
  dark: boolean;
  bg: string;
  card: string;
  cardAlt: string;
  text: string;
  sub: string;
  faint: string;
  border: string;
  primary: string;
  primarySoft: string;
  income: string;
  incomeSoft: string;
  refund: string;
  refundSoft: string;
  danger: string;
  dangerSoft: string;
}

const light: Theme = {
  dark: false,
  bg: '#F4F5F7',
  card: '#FFFFFF',
  cardAlt: '#F1F2F5',
  text: '#17181C',
  sub: '#6B7280',
  faint: '#9CA3AF',
  border: '#ECEEF1',
  primary: '#4F6BED',
  primarySoft: '#EAEEFD',
  income: '#16A34A',
  incomeSoft: '#E7F6EC',
  refund: '#0E7490',
  refundSoft: '#E0F2F7',
  danger: '#E5484D',
  dangerSoft: '#FDECEC',
};

const dark: Theme = {
  dark: true,
  bg: '#0F1115',
  card: '#191C22',
  cardAlt: '#22262E',
  text: '#F3F4F6',
  sub: '#9CA3AF',
  faint: '#6B7280',
  border: '#262A33',
  primary: '#7C90F5',
  primarySoft: '#1E2540',
  income: '#4ADE80',
  incomeSoft: '#12331F',
  refund: '#67E8F9',
  refundSoft: '#0F2E36',
  danger: '#F87171',
  dangerSoft: '#3A1A1C',
};

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? dark : light;
}

export const PALETTE = {
  primary: '#4F6BED',
  income: '#16A34A',
  danger: '#E5484D',
  refund: '#0E7490',
  amber: '#F59E0B',
  series: ['#4F6BED', '#06B6D4', '#F97362', '#A855F7', '#F59E0B', '#10B981', '#EC4899', '#64748B', '#84CC16', '#FB923C', '#22C55E', '#6366F1', '#14B8A6', '#E5484D'],
};
