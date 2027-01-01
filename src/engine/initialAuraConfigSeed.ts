export const INITIAL_AURA_SETTINGS_URL =
  '/assets/aistudio/Kurogane-Aura-Saved-Settings_e89e937a.json';

export const INITIAL_AURA_SEED_MARKER_KEY =
  'kurogane_aura_initial_seed_e89e937a_v1';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function applyInitialAuraConfigSeed(
  storage: StorageLike,
  payload: unknown,
  markerKey: string = INITIAL_AURA_SEED_MARKER_KEY
): boolean {
  if (storage.getItem(markerKey) === '1') {
    return false;
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return false;
  }

  const entries = Object.entries(payload as Record<string, unknown>);
  if (entries.length === 0) {
    return false;
  }

  for (const [key, value] of entries) {
    if (value !== undefined) {
      storage.setItem(key, JSON.stringify(value));
    }
  }

  storage.setItem(markerKey, '1');
  return true;
}

export async function seedInitialAuraConfigBeforeMount(options?: {
  storage?: StorageLike;
  fetchImpl?: typeof fetch;
  url?: string;
  markerKey?: string;
}): Promise<boolean> {
  try {
    const storage =
      options?.storage ??
      (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!storage) return false;

    const markerKey = options?.markerKey ?? INITIAL_AURA_SEED_MARKER_KEY;
    if (storage.getItem(markerKey) === '1') {
      return false;
    }

    const fetchImpl =
      options?.fetchImpl ??
      (typeof fetch !== 'undefined' ? fetch : undefined);
    if (!fetchImpl) return false;

    const url = options?.url ?? INITIAL_AURA_SETTINGS_URL;
    const response = await fetchImpl(url, { cache: 'no-store' });
    if (!response.ok) return false;

    const payload: unknown = await response.json();
    return applyInitialAuraConfigSeed(storage, payload, markerKey);
  } catch {
    return false;
  }
}
