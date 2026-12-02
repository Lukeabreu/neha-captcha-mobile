import AsyncStorage from '@react-native-async-storage/async-storage';

import { SavedPc } from '../protocol/types';

const STORAGE_KEY = 'neha.savedPcs.v1';

function isSavedPc(value: unknown): value is SavedPc {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const obj = value as Record<string, unknown>;
  return (
    typeof obj.pcId === 'string' &&
    typeof obj.name === 'string' &&
    typeof obj.url === 'string' &&
    typeof obj.deviceId === 'string' &&
    typeof obj.interactive === 'boolean' &&
    typeof obj.pairedAt === 'number'
  );
}

export async function listSavedPcs(): Promise<SavedPc[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isSavedPc);
  } catch {
    return [];
  }
}

export async function getSavedPc(pcId: string): Promise<SavedPc | null> {
  const pcs = await listSavedPcs();
  return pcs.find(pc => pc.pcId === pcId) ?? null;
}

export async function upsertSavedPc(pc: SavedPc): Promise<SavedPc[]> {
  const pcs = await listSavedPcs();
  const index = pcs.findIndex(existing => existing.pcId === pc.pcId);
  if (index >= 0) {
    pcs[index] = pc;
  } else {
    pcs.push(pc);
  }
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pcs));
  return pcs;
}

export async function removeSavedPc(pcId: string): Promise<SavedPc[]> {
  const pcs = (await listSavedPcs()).filter(pc => pc.pcId !== pcId);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(pcs));
  return pcs;
}

/** Non-secret random identifier, generated once per pairing. */
export function generateDeviceId(random: () => number = Math.random): string {
  const hex = (length: number): string => {
    let out = '';
    while (out.length < length) {
      out += Math.floor(random() * 16).toString(16);
    }
    return out;
  };
  return `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`;
}
