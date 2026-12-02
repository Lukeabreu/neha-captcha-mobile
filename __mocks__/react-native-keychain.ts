interface Credentials {
  username: string;
  password: string;
}

const store = new Map<string, Credentials>();

export const ACCESSIBLE = {
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly',
  WHEN_UNLOCKED: 'AccessibleWhenUnlocked',
};

export const SECURITY_LEVEL = {
  ANY: 'ANY',
};

function keyFor(options?: { service?: string }): string {
  return options?.service ?? 'default';
}

export async function setGenericPassword(
  username: string,
  password: string,
  options?: { service?: string },
): Promise<{ service: string }> {
  store.set(keyFor(options), { username, password });
  return { service: keyFor(options) };
}

export async function getGenericPassword(options?: {
  service?: string;
}): Promise<false | (Credentials & { service: string })> {
  const entry = store.get(keyFor(options));
  if (!entry) {
    return false;
  }
  return { ...entry, service: keyFor(options) };
}

export async function resetGenericPassword(options?: {
  service?: string;
}): Promise<boolean> {
  return store.delete(keyFor(options));
}

export function __clearKeychain(): void {
  store.clear();
}
