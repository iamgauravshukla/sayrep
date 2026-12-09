import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { PaywallModal } from '@/components/gym/PaywallModal';
import { AppDialogHost } from '@/components/ui/AppDialog';
import { ProBadge } from '@/components/ui/ProBadge';
import { Onboarding } from '@/components/Onboarding';
import { initIap } from '@/lib/iap';
import { useAppScheme } from '@/store/themeStore';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  const colorScheme = useAppScheme();
  useEffect(() => {
    void initIap();
  }, []);
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <AppTabs />
      <ProBadge />
      <AppDialogHost />
      <PaywallModal />
      <Onboarding />
    </ThemeProvider>
  );
}
