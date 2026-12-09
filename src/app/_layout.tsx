import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AppDialogHost } from '@/components/ui/AppDialog';
import { Onboarding } from '@/components/Onboarding';
import { useAppScheme } from '@/store/themeStore';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useAppScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
      <AppDialogHost />
      <Onboarding />
    </ThemeProvider>
  );
}
