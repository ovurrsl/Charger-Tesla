import { describe, expect, it } from "vitest";

import { mergeStations } from "./merge.ts";
import type { Station } from "./types.ts";

function station(partial: Partial<Station> & Pick<Station, "id" | "lat" | "lon" | "name">): Station {
  return {
    operator: "Operatör bilinmiyor",
    supercharger: false,
    connectors: [],
    maxKw: null,
    maxKwEstimated: false,
    points: null,
    status: "unknown",
    fee: "unknown",
    hours: null,
    access: null,
    address: null,
    website: null,
    ...partial,
  };
}

describe("istasyon birleştirme", () => {
  it("yakın Supercharger kaydını ikinci iğne yapmaz, gücü tamamlar", () => {
    const osm = station({
      id: "node/1",
      name: "İstanbul Supercharger",
      lat: 41.0674,
      lon: 29.0172,
      operator: "Tesla",
      supercharger: true,
      maxKw: null,
      points: null,
    });
    const extra = station({
      id: "sc/1",
      name: "Istanbul",
      lat: 41.0675,
      lon: 29.0173,
      operator: "Tesla",
      supercharger: true,
      maxKw: 250,
      points: 12,
    });
    const merged = mergeStations([osm], [extra], 120);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.maxKw).toBe(250);
    expect(merged[0]?.points).toBe(12);
    expect(merged[0]?.name).toBe("İstanbul Supercharger");
  });

  it("eşleşmeyen kaydı listeye ekler", () => {
    const osm = station({ id: "node/1", name: "Voltrun", lat: 41.03, lon: 28.97 });
    const extra = station({ id: "sc/2", name: "Edirne", lat: 41.68, lon: 26.58, supercharger: true });
    const merged = mergeStations([osm], [extra], 120);
    expect(merged.map((item) => item.id)).toEqual(["node/1", "sc/2"]);
  });
});
