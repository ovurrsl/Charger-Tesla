import { afterEach, describe, expect, it, vi } from "vitest";

import { loadStations } from "./api.ts";

describe("istasyon yükleme ve önbellek", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("taze boş önbelleği tekrar Overpass'e sormadan kullanır", async () => {
    let overpassCalls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("overpass")) {
        overpassCalls++;
        return new Response(JSON.stringify({ elements: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ stations: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const first = await loadStations(39.1, 35.2, 18_000);
    expect(first.stations).toEqual([]);
    expect(overpassCalls).toBe(1);

    const second = await loadStations(39.1, 35.2, 18_000);
    expect(second.stations).toEqual([]);
    expect(overpassCalls).toBe(1);
  });

  it("çevrimdışıyken İstanbul yedeği de erişilemezse Türkçe hata döndürür", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));
    await expect(loadStations(41.015, 28.979, 18_000)).rejects.toThrow("Şarj verisi alınamadı");
  });
});
