import { describe, expect, it } from "vitest";

import { EMPTY_TTL_MS, FRESH_TTL_MS, pickCache, type CacheRecord } from "./cache.ts";

function record(partial: Partial<CacheRecord> & Pick<CacheRecord, "lat" | "lon" | "at">): CacheRecord {
  return {
    radius: 18_000,
    ttl: FRESH_TTL_MS,
    stations: [{ id: "node/1" } as CacheRecord["stations"][number]],
    ...partial,
  };
}

const now = 1_000_000_000_000;

describe("Overpass önbelleği", () => {
  it("aynı bölgenin taze kaydını ağ isteği olmadan kullanır", () => {
    const hit = pickCache([record({ lat: 41.01, lon: 28.98, at: now - 60_000 })], 41.015, 28.979, 18_000, now);
    expect(hit?.fresh).toBe(true);
  });

  it("süresi dolmuş ama bir haftadan yeni kaydı eskimiş sayar", () => {
    const hit = pickCache([record({ lat: 41.01, lon: 28.98, at: now - FRESH_TTL_MS - 1000 })], 41.015, 28.979, 18_000, now);
    expect(hit?.fresh).toBe(false);
  });

  it("bir haftadan eski kaydı ve uzak bölgeyi yok sayar", () => {
    const old = record({ lat: 41.01, lon: 28.98, at: now - 8 * 24 * 60 * 60 * 1000 });
    const far = record({ lat: 39.92, lon: 32.85, at: now - 1000 });
    expect(pickCache([old, far], 41.015, 28.979, 18_000, now)).toBeNull();
  });

  it("boş sonucu kısa süre tutar, sonra yeniden dener", () => {
    const empty = record({ lat: 41.01, lon: 28.98, at: now - 1000, ttl: EMPTY_TTL_MS, stations: [] });
    expect(pickCache([empty], 41.015, 28.979, 18_000, now)?.fresh).toBe(true);
    const expired = record({ lat: 41.01, lon: 28.98, at: now - EMPTY_TTL_MS - 1000, ttl: EMPTY_TTL_MS, stations: [] });
    expect(pickCache([expired], 41.015, 28.979, 18_000, now)).toBeNull();
  });
});
