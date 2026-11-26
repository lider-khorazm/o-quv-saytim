// Yagona Markaziy Ma'lumotlar Bazasi bilan sinxronlash (PostgreSQL + Oflayn Kesh).
// Onlayn bo'lganda barcha ma'lumotlar markaziy server bazasiga saqlanadi.
// Oflayn rejimda (yoki yuklab olingan ilovada internet yo'qligida) oxirgi nusxa
// va kiritilgan o'zgarishlar mahalliy xotirada saqlanib turadi va internet ulangach
// avtomatik ravishda markaziy serverga yuboriladi!

import { getApiUrl } from '../utils/platformDetect';

export type SyncStatus = 'connecting' | 'online' | 'offline';

const OFFLINE_SNAPSHOT_KEY = 'devmaster_offline_snapshot_v1';
const OFFLINE_DIRTY_KEY = 'devmaster_offline_dirty_v1';

interface OfflineSnapshot {
  savedAt: number;
  keys: Record<string, { value: unknown; version: number }>;
}

const cache = new Map<string, unknown>(); // Joriy qiymat (xotirada)
const base = new Map<string, unknown>(); // Serverdan oxirgi marta tasdiqlangan qiymat
const versions = new Map<string, number>();
const dirty = new Set<string>();
const pushing = new Set<string>();
const failed = new Set<string>();
let keys: string[] = [];
let status: SyncStatus = 'connecting';
let activeBackendName = 'postgres';
let pollTimer: ReturnType<typeof setInterval> | null = null;
let onlineListenersBound = false;

export const STORE_EVENT = 'devmaster-store-updated';
export const STATUS_EVENT = 'devmaster-sync-status';

export function getSyncStatus(): SyncStatus {
  return status;
}

export function getActiveBackendName(): string {
  return activeBackendName;
}

export function getPendingOfflineChangesCount(): number {
  return new Set([...dirty, ...failed]).size;
}

function setStatus(next: SyncStatus) {
  if (status === next) return;
  status = next;
  window.dispatchEvent(new CustomEvent(STATUS_EVENT, { detail: next }));
}

function notifyChanged() {
  window.dispatchEvent(new Event(STORE_EVENT));
}

function saveOfflineSnapshot() {
  try {
    const snapshot: OfflineSnapshot = {
      savedAt: Date.now(),
      keys: {},
    };
    for (const k of keys) {
      if (cache.has(k)) {
        snapshot.keys[k] = {
          value: cache.get(k),
          version: versions.get(k) ?? 0,
        };
      }
    }
    localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Quota exceeded or private browsing — continue in memory
  }
}

function loadOfflineSnapshot(): OfflineSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshot;
    if (parsed && parsed.keys && typeof parsed.keys === 'object') {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function persistDirtyKeys() {
  try {
    const list = Array.from(new Set([...dirty, ...failed]));
    if (list.length === 0) {
      localStorage.removeItem(OFFLINE_DIRTY_KEY);
    } else {
      localStorage.setItem(OFFLINE_DIRTY_KEY, JSON.stringify(list));
    }
  } catch {
    // ignore
  }
}

function loadPersistedDirtyKeys(): string[] {
  try {
    const raw = localStorage.getItem(OFFLINE_DIRTY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function clearOfflineMirror() {
  try {
    localStorage.removeItem(OFFLINE_SNAPSHOT_KEY);
    localStorage.removeItem(OFFLINE_DIRTY_KEY);
  } catch {
    // ignore
  }
}

/**
 * Eski versiya kalitlarini tozalaydi (yangi oflayn kesh tizimi OFFLINE_SNAPSHOT_KEY orqali boshqariladi).
 */
function purgeLegacyLocalStorageForSharedKeys(sharedKeys: string[]) {
  try {
    for (const k of sharedKeys) {
      localStorage.removeItem(k);
    }
    localStorage.removeItem('devmaster_teachers_v2');
    localStorage.removeItem('devmaster_students_v1');
  } catch {
    // ignore
  }
}

async function fetchJson(url: string, init?: RequestInit, timeoutMs = 9000): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(getApiUrl(url), { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// ---- 3 tomonlama birlashtirish (id bo'yicha) ----
type Item = { id?: unknown };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function merge(baseVal: unknown, mine: unknown, theirs: unknown): unknown {
  const arrs = [mine, theirs].every(Array.isArray);
  const baseArr = Array.isArray(baseVal) ? baseVal : [];
  if (!arrs) return mine;
  const all = [...(mine as Item[]), ...(theirs as Item[]), ...(baseArr as Item[])];
  if (!all.every((x) => x && typeof x === 'object' && typeof x.id === 'string')) return mine;

  const toMap = (a: Item[]) => new Map(a.map((x) => [x.id as string, x]));
  const b = toMap(baseArr as Item[]);
  const m = toMap(mine as Item[]);
  const result = toMap(theirs as Item[]);

  for (const [id, item] of m) {
    if (!result.has(id)) {
      if (!b.has(id) || !same(item, b.get(id))) result.set(id, item);
    } else if (!same(item, b.get(id))) {
      result.set(id, item);
    }
  }
  for (const id of b.keys()) if (!m.has(id)) result.delete(id);
  return [...result.values()];
}

// ---- Markaziy Bazaga Yuborish ----
async function pushOnce(key: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Offline');
  }
  for (let attempt = 0; attempt < 6; attempt++) {
    const mine = cache.get(key);
    const res = await fetchJson(`/api/store/${key}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: mine, baseVersion: versions.get(key) ?? 0 }),
    });
    if (res.ok) {
      const data = await res.json();
      versions.set(key, data.version);
      if (data.backend) activeBackendName = data.backend;
      base.set(key, mine);
      saveOfflineSnapshot();
      return;
    }
    if (res.status === 409) {
      const { value: theirs, version } = await res.json();
      const merged = merge(base.get(key), cache.get(key), theirs);
      cache.set(key, merged);
      base.set(key, theirs);
      versions.set(key, version);
      saveOfflineSnapshot();
      notifyChanged();
      continue;
    }
    throw new Error(`Server javobi: ${res.status}`);
  }
  throw new Error('Birlashtirishda takroriy ziddiyat');
}

function schedulePush(key: string) {
  dirty.add(key);
  saveOfflineSnapshot();
  persistDirtyKeys();
  if (pushing.has(key)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    failed.add(key);
    persistDirtyKeys();
    setStatus('offline');
    return;
  }
  pushing.add(key);
  (async () => {
    try {
      while (dirty.has(key)) {
        dirty.delete(key);
        await pushOnce(key);
      }
      failed.delete(key);
      persistDirtyKeys();
      if (failed.size === 0) setStatus('online');
    } catch (err) {
      console.warn("Markaziy bazaga saqlash kutilmoqda (oflayn navbat):", key, err);
      failed.add(key);
      persistDirtyKeys();
      setStatus('offline');
    } finally {
      pushing.delete(key);
    }
  })();
}

// ---- Ommaviy API ----
export function isShared(key: string): boolean {
  return keys.includes(key);
}

export function hasShared(key: string): boolean {
  return cache.has(key);
}

export function getShared<T>(key: string, fallback: T): T {
  return cache.has(key) ? (cache.get(key) as T) : fallback;
}

export function setShared(key: string, value: unknown): void {
  cache.set(key, value);
  schedulePush(key);
}

/**
 * Markaziy bazani to'liq 0 qilish (barcha o'quvchilar, ustozlar, testlar va chatlarni tozalash)
 */
export async function resetCentralDatabase(adminSecret?: string): Promise<boolean> {
  try {
    const res = await fetchJson('/api/store/reset', {
      method: 'POST',
      headers: { 'x-admin-secret': adminSecret || '' },
    });
    if (!res.ok) return false;
    const data: {
      ok: boolean;
      keys: Record<string, { value: unknown; version: number }>;
      backend?: string;
    } = await res.json();
    if (data.backend) activeBackendName = data.backend;
    dirty.clear();
    failed.clear();
    clearOfflineMirror();
    for (const key of keys) {
      const row = data.keys?.[key];
      cache.set(key, row ? row.value : []);
      base.set(key, row ? row.value : []);
      versions.set(key, row ? row.version : 100);
    }
    purgeLegacyLocalStorageForSharedKeys(keys);
    saveOfflineSnapshot();
    setStatus('online');
    notifyChanged();
    return true;
  } catch (err) {
    console.error("Markaziy bazani tozalashda xato:", err);
    return false;
  }
}

export async function pull(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Offline');
  }
  const res = await fetchJson('/api/store');
  if (!res.ok) throw new Error(`Server javobi: ${res.status}`);
  const data: {
    keys: Record<string, { value: unknown; version: number }>;
    backend?: string;
  } = await res.json();
  if (data.backend) activeBackendName = data.backend;

  let changed = false;
  for (const key of keys) {
    const row = data.keys[key];
    if (!row) continue;
    if (dirty.has(key) || pushing.has(key) || failed.has(key)) continue;
    if (versions.get(key) === row.version) continue;
    cache.set(key, row.value);
    base.set(key, row.value);
    versions.set(key, row.version);
    changed = true;
  }
  if (changed) {
    saveOfflineSnapshot();
  }
  return changed;
}

export async function flushOfflineQueue(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setStatus('offline');
    return;
  }
  const pendingKeys = Array.from(new Set([...failed, ...dirty]));
  for (const key of pendingKeys) {
    failed.delete(key);
    if (!versions.has(key)) versions.set(key, 0);
    schedulePush(key);
  }
  try {
    if (await pull()) notifyChanged();
    if (failed.size === 0 && pushing.size === 0) setStatus('online');
  } catch {
    setStatus('offline');
  }
}

export async function initRemote(sharedKeys: string[]): Promise<void> {
  keys = sharedKeys;
  purgeLegacyLocalStorageForSharedKeys(sharedKeys);

  const snapshot = loadOfflineSnapshot();
  const persistedDirty = new Set(loadPersistedDirtyKeys());

  // 1. Avval oflayn keshdan xotirani to'ldirib olamiz (oflayn ishga tushganda darhol tayyor bo'ladi)
  if (snapshot) {
    for (const key of keys) {
      const snapRow = snapshot.keys[key];
      if (snapRow) {
        cache.set(key, snapRow.value);
        base.set(key, snapRow.value);
        versions.set(key, snapRow.version ?? 0);
      }
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Offline');
    }
    const res = await fetchJson('/api/store');
    if (!res.ok) throw new Error(`Server javobi: ${res.status}`);
    const data: {
      keys: Record<string, { value: unknown; version: number }>;
      backend?: string;
    } = await res.json();
    if (data.backend) activeBackendName = data.backend;

    for (const key of keys) {
      const row = data.keys[key];
      if (persistedDirty.has(key) && snapshot?.keys[key]) {
        // Oflayn rejimda qilingan o'zgarishlarni server bilan birlashtirib, bazaga yuboramiz
        const merged = row
          ? merge([], snapshot.keys[key].value, row.value)
          : snapshot.keys[key].value;
        cache.set(key, merged);
        base.set(key, row ? row.value : []);
        versions.set(key, row ? row.version : 0);
        schedulePush(key);
      } else if (row) {
        cache.set(key, row.value);
        base.set(key, row.value);
        versions.set(key, row.version);
      } else if (!cache.has(key)) {
        cache.set(key, []);
        base.set(key, []);
        versions.set(key, 1);
      }
    }
    saveOfflineSnapshot();
    setStatus('online');
  } catch (err) {
    console.warn("Oflayn rejimda ishga tushdi — mahalliy nusxa faol:", err);
    for (const key of keys) {
      if (!cache.has(key)) {
        cache.set(key, []);
        base.set(key, []);
        versions.set(key, 0);
      }
      if (persistedDirty.has(key)) {
        failed.add(key);
      }
    }
    setStatus('offline');
  }
}

export function startPolling(intervalMs = 4000): void {
  if (!onlineListenersBound && typeof window !== 'undefined') {
    onlineListenersBound = true;
    window.addEventListener('online', () => {
      flushOfflineQueue();
    });
    window.addEventListener('offline', () => {
      setStatus('offline');
    });
  }

  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      return;
    }
    try {
      for (const key of [...failed]) {
        failed.delete(key);
        if (!versions.has(key)) versions.set(key, 0);
        schedulePush(key);
      }
      if (await pull()) notifyChanged();
      if (failed.size === 0 && pushing.size === 0) setStatus('online');
    } catch {
      setStatus('offline');
    }
  }, intervalMs);
}
