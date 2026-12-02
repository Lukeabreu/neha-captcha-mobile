import * as Keychain from 'react-native-keychain';

const SERVICE_PREFIX = 'app.nehacaptcha.auth.';
const ACCOUNT = 'auth_token';

function serviceFor(pcId: string): string {
  return `${SERVICE_PREFIX}${pcId}`;
}

/**
 * Auth tokens use the iOS Keychain or Android's protected credential store.
 * They are never written to AsyncStorage, plain files or logs. One service per PC so
 * lookups stay unambiguous.
 */
export async function saveAuthToken(
  pcId: string,
  authToken: string,
): Promise<void> {
  await Keychain.setGenericPassword(ACCOUNT, authToken, {
    service: serviceFor(pcId),
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getAuthToken(pcId: string): Promise<string | null> {
  const credentials = await Keychain.getGenericPassword({
    service: serviceFor(pcId),
  });
  if (!credentials) {
    return null;
  }
  return credentials.password;
}

export async function deleteAuthToken(pcId: string): Promise<void> {
  await Keychain.resetGenericPassword({ service: serviceFor(pcId) });
}
