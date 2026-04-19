export const colors = {
  // Brand
  primary: '#1A56DB',
  primaryDark: '#1342B0',
  primaryLight: '#EBF0FD',

  // Neutrals
  background: '#F5F7FA',
  surface: '#FFFFFF',
  border: '#E5E7EB',
  divider: '#F3F4F6',

  // Text
  textPrimary: '#111928',
  textSecondary: '#6B7280',
  textDisabled: '#9CA3AF',
  placeholder: '#9CA3AF',

  // Semantic
  success: '#057A55',
  successBg: '#F3FAF7',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  warning: '#B45309',
  warningBg: '#FFFBEB',

  // Fixed
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export type ColorKey = keyof typeof colors;
