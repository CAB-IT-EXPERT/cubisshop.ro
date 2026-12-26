import { useEffect, useState, type PropsWithChildren } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Theme } from '@/constants/colors';
import { useAuth } from '@/contexts/AuthContext';
import { BrandImage } from '@/contexts/BrandingContext';

const LOGO_VISIBLE_MS = 850;
const LOGO_TIMEOUT_MS = 1200;

export default function AppStartupLoader({ children, fontsReady }: PropsWithChildren<{ fontsReady: boolean }>) {
  const { initializing } = useAuth();
  const [logo, setLogo] = useState<'loading' | 'visible' | 'fallback'>('loading');
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    // A slow branding image must never hold the native splash indefinitely.
    if (logo === 'loading') {
      const timeout = setTimeout(() => setLogo('fallback'), LOGO_TIMEOUT_MS);
      return () => clearTimeout(timeout);
    }

    SplashScreen.hideAsync().catch(() => {});
    const timer = setTimeout(() => setFinished(true), LOGO_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [logo]);

  if (finished && fontsReady && !initializing) return <>{children}</>;

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <BrandImage
        kind="logo"
        preview={logo === 'fallback' ? null : undefined}
        accessibilityLabel="Cubis Shop"
        style={styles.logo}
        fadeDuration={0}
        onLoad={() => setLogo(state => state === 'loading' ? 'visible' : state)}
      />
      <ActivityIndicator
        accessibilityLabel="Se încarcă aplicația"
        size="small"
        color={Theme.colors.brand.primary}
        style={styles.progress}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Theme.colors.surface.base,
  },
  logo: { width: '74%', maxWidth: 280, height: 156 },
  progress: { position: 'absolute', bottom: '14%' },
});
