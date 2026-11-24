import type { DeviceInfo } from '@tripmate/types';
import Constants from 'expo-constants';
import { randomUUID } from 'expo-crypto';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { secureStore } from './storage/secure';

const DEVICE_ID_KEY = 'tripmate.device-id';
let cached: string | null = null;

/** A random id for this installation (not a hardware identifier). Used to label sessions and rate-limit codes. */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  let id = await secureStore.get(DEVICE_ID_KEY);
  if (!id) {
    id = `d-${randomUUID()}`;
    await secureStore.set(DEVICE_ID_KEY, id);
  }
  cached = id;
  return id;
}

export async function getDeviceInfo(): Promise<DeviceInfo> {
  const platform = Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB';
  const name = Device.deviceName ?? Device.modelName ?? (platform === 'WEB' ? 'Web browser' : undefined);
  return {
    id: await getDeviceId(),
    platform,
    ...(name ? { name: name.slice(0, 120) } : {}),
    appVersion: Constants.expoConfig?.version ?? '0.0.0',
  };
}
