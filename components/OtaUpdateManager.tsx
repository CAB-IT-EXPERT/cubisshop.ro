import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';

const MIN_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export default function OtaUpdateManager() {
  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android' || !Updates.isEnabled || Updates.isEmergencyLaunch) return;

    // Expo already checks on cold start (ON_LOAD). For long sessions also
    // check when returning to the app. Never reload an unsaved form.
    let lastCheckAt = Date.now();
    let checking = false;
    let downloaded = false;
    let active = true;
    const checkInBackground = async () => {
      const now = Date.now();
      if (!active || checking || downloaded || now - lastCheckAt < MIN_CHECK_INTERVAL_MS) return;
      checking = true;
      lastCheckAt = now;
      try {
        const update = await Updates.checkForUpdateAsync();
        if (active && (update.isAvailable || update.isRollBackToEmbedded)) {
          await Updates.fetchUpdateAsync();
          downloaded = true;
        }
      } catch {
        // Actualizarea OTA este opțională: aplicația continuă normal când dispozitivul este offline.
      } finally {
        checking = false;
      }
    };

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkInBackground();
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return null;
}
