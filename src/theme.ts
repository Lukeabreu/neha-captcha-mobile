import {
  ColorValue,
  DynamicColorIOS,
  Platform,
  useColorScheme,
} from 'react-native';

export interface AppColors {
  background: ColorValue;
  groupedBackground: ColorValue;
  card: ColorValue;
  text: ColorValue;
  secondaryText: ColorValue;
  separator: ColorValue;
  tint: ColorValue;
  destructive: ColorValue;
  success: ColorValue;
  warning: ColorValue;
}

/** The purple of the desktop app. The light one is darker so white text on it stays readable. */
export const brand = { light: '#7566E0', dark: '#8B7BFF' };

const light: Record<keyof AppColors, string> = {
  background: '#FFFFFF',
  groupedBackground: '#F2F2F7',
  card: '#FFFFFF',
  text: '#000000',
  secondaryText: '#6C6C70',
  separator: '#C6C6C8',
  tint: brand.light,
  destructive: '#FF3B30',
  success: '#34C759',
  warning: '#FF9500',
};

const dark: Record<keyof AppColors, string> = {
  background: '#000000',
  groupedBackground: '#000000',
  card: '#1C1C1E',
  text: '#FFFFFF',
  secondaryText: '#98989F',
  separator: '#38383A',
  tint: brand.dark,
  destructive: '#FF453A',
  success: '#30D158',
  warning: '#FF9F0A',
};

function buildDynamic(): AppColors {
  const keys = Object.keys(light) as (keyof AppColors)[];
  const colors = {} as Record<keyof AppColors, ColorValue>;
  for (const key of keys) {
    colors[key] = DynamicColorIOS({ light: light[key], dark: dark[key] });
  }
  return colors;
}

/** System dynamic colors; automatically track light/dark mode. */
export function useAppColors(): AppColors {
  const scheme = useColorScheme();
  if (Platform.OS === 'ios') {
    return buildDynamic();
  }
  return scheme === 'dark' ? dark : light;
}
