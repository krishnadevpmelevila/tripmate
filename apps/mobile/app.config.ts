import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Extends app.json with build-time secrets. Maps SDK keys are restricted per platform/bundle ID
 * and come from the build environment (EAS secrets), never from the repo.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  extra: {
    ...config.extra,
    // The key itself stays in the native manifest; JS only needs to know whether tiles can load.
    androidMapsKeyConfigured: Boolean(process.env.MAPS_ANDROID_API_KEY),
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'TripMate uses your location to suggest pickup points near you and, while you drive a trip, to show passengers where you are.',
      },
    ],
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: process.env.MAPS_ANDROID_API_KEY,
        iosGoogleMapsApiKey: process.env.MAPS_IOS_API_KEY,
      },
    ],
  ],
});
