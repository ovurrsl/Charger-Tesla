import { distanceMeters } from "./geo.ts";
import type { Station } from "./types.ts";

export const FRESH_TTL_MS = 6 * 60 * 60 * 1000;
export const EMPTY_TTL_MS = 30 * 60 * 1000;
export const STALE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type CacheRecord = {
  lat: number;
  lon: number;
  radius: number;
  at: number;
  ttl: number;
  stations: Station[];
};

export type CacheHit = {
  record: CacheRecord;
  fresh: boolean;
};

export function pickCache(
  records: CacheRecord[],
  lat: number,
  lon: number,
  radius: number,
  now: number,
): CacheHit | null {
  let best: CacheRecord | null = null;
  let bestDistance = Infinity;
  for (const record of records) {
    if (!record || !Array.isArray(record.stations)) continue;
    const age = now - record.at;
    if (age > STALE_TTL_MS || age < 0) continue;
    const fresh = age <= record.ttl;
    if (record.stations.length === 0 && !fresh) continue;
    if (record.radius < radius * 0.75) continue;
    const away = distanceMeters(lat, lon, record.lat, record.lon);
    if (away > Math.min(record.radius, radius) * 0.5) continue;
    if (away < bestDistance) {
      best = record;
      bestDistance = away;
    }
  }
  if (!best) return null;
  return { record: best, fresh: now - best.at <= best.ttl };
}

const DB_NAME = "sarj-noktasi";
const STORE = "areas";
const BUNDLE = "bundle";

let memory: CacheRecord[] | null = null;

export async function lookupCache(lat: number, lon: number, radius: number): Promise<CacheHit | null> {
  const records = await readRecords();
  return pickCache(records, lat, lon, radius, Date.now());
}

export async function storeCache(record: CacheRecord): Promise<void> {
  const records = await readRecords();
  const kept = records.filter((item) => distanceMeters(item.lat, item.lon, record.lat, record.lon) > 1500);
  kept.push(record);
  kept.sort((a, b) => b.at - a.at);
  await writeRecords(kept.slice(0, 8));
}

async function readRecords(): Promise<CacheRecord[]> {
  if (memory) return memory;
  try {
    const db = await openDb();
    const raw = await idbRequest(db.transaction(STORE, "readonly").objectStore(STORE).get(BUNDLE));
    db.close();
    return Array.isArray(raw) ? (raw as CacheRecord[]) : [];
  } catch {
    memory = [];
    return memory;
  }
}

async function writeRecords(records: CacheRecord[]): Promise<void> {
  if (memory) {
    memory = records;
    return;
  }
  try {
    const db = await openDb();
    await idbRequest(db.transaction(STORE, "readwrite").objectStore(STORE).put(records, BUNDLE));
    db.close();
  } catch {
    memory = records;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB yok"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexedDB"));
  });
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("indexedDB"));
  });
}
