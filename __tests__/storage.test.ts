import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  deleteAuthToken,
  getAuthToken,
  saveAuthToken,
} from '../src/storage/credentials';
import {
  generateDeviceId,
  getSavedPc,
  listSavedPcs,
  removeSavedPc,
  upsertSavedPc,
} from '../src/storage/pcStore';
import { SavedPc } from '../src/protocol/types';

const Keychain = require('react-native-keychain');

function samplePc(overrides: Partial<SavedPc> = {}): SavedPc {
  return {
    pcId: 'stable-id',
    name: 'Office PC',
    url: 'ws://192.168.1.20:8765/mobile',
    deviceId: 'dev-1',
    interactive: false,
    pairedAt: 1_790_000_000_000,
    ...overrides,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  Keychain.__clearKeychain();
});

describe('pcStore (non-secret metadata)', () => {
  it('starts empty and tolerates corrupt data', async () => {
    expect(await listSavedPcs()).toEqual([]);
    await AsyncStorage.setItem('neha.savedPcs.v1', '{corrupt');
    expect(await listSavedPcs()).toEqual([]);
    await AsyncStorage.setItem(
      'neha.savedPcs.v1',
      JSON.stringify([{ nope: true }, samplePc()]),
    );
    expect(await listSavedPcs()).toEqual([samplePc()]);
  });

  it('upserts, reads, renames and removes saved PCs', async () => {
    await upsertSavedPc(samplePc());
    await upsertSavedPc(samplePc({ pcId: 'second', name: 'Laptop' }));
    expect(await listSavedPcs()).toHaveLength(2);

    await upsertSavedPc(samplePc({ name: 'Renamed PC' }));
    const renamed = await getSavedPc('stable-id');
    expect(renamed?.name).toBe('Renamed PC');
    expect(renamed?.deviceId).toBe('dev-1');

    await removeSavedPc('stable-id');
    expect(await getSavedPc('stable-id')).toBeNull();
    expect(await listSavedPcs()).toHaveLength(1);
  });

  it('never stores credentials in AsyncStorage', async () => {
    await saveAuthToken('stable-id', 'super-secret-token');
    await upsertSavedPc(samplePc());

    const keys = await AsyncStorage.getAllKeys();
    for (const key of keys) {
      const value = await AsyncStorage.getItem(key);
      expect(value ?? '').not.toContain('super-secret-token');
    }
  });
});

describe('credentials (Keychain only)', () => {
  it('saves, reads and deletes tokens per PC', async () => {
    await saveAuthToken('pc-a', 'token-a');
    await saveAuthToken('pc-b', 'token-b');
    expect(await getAuthToken('pc-a')).toBe('token-a');
    expect(await getAuthToken('pc-b')).toBe('token-b');

    await deleteAuthToken('pc-a');
    expect(await getAuthToken('pc-a')).toBeNull();
    expect(await getAuthToken('pc-b')).toBe('token-b');

    expect(await getAuthToken('never-saved')).toBeNull();
  });

  it('overwrites a token when re-pairing the same PC', async () => {
    await saveAuthToken('pc-a', 'old-token');
    await saveAuthToken('pc-a', 'new-token');
    expect(await getAuthToken('pc-a')).toBe('new-token');
  });
});

describe('generateDeviceId', () => {
  it('produces uuid-shaped ids and is deterministic with a seeded source', () => {
    const id = generateDeviceId(() => 0.5);
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(generateDeviceId(() => 0.5)).toBe(id);
    expect(generateDeviceId()).not.toBe(generateDeviceId());
  });
});
