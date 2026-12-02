import { Platform } from 'react-native';
import {
  check,
  PERMISSIONS,
  request,
  RESULTS,
} from 'react-native-permissions';

const CAMERA_PERMISSION = Platform.select({
  ios: PERMISSIONS.IOS.CAMERA,
  android: PERMISSIONS.ANDROID.CAMERA,
});

export type CameraPermissionState = 'granted' | 'blocked';

/**
 * Camera permission is requested only from the explicit "Scan QR Code"
 * action. Returns 'granted' or 'blocked' (denied/permanently denied).
 */
export async function ensureCameraPermission(): Promise<CameraPermissionState> {
  if (!CAMERA_PERMISSION) {
    return 'blocked';
  }
  try {
    let status = await check(CAMERA_PERMISSION);
    if (status === RESULTS.DENIED) {
      status = await request(CAMERA_PERMISSION);
    }
    if (status === RESULTS.GRANTED || status === RESULTS.LIMITED) {
      return 'granted';
    }
    return 'blocked';
  } catch {
    return 'blocked';
  }
}

export async function hasCameraPermission(): Promise<boolean> {
  if (!CAMERA_PERMISSION) {
    return false;
  }
  try {
    const status = await check(CAMERA_PERMISSION);
    return status === RESULTS.GRANTED || status === RESULTS.LIMITED;
  } catch {
    return false;
  }
}
