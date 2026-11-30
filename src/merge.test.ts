import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { compactToStation, mergeStations, type CompactStation } from "./merge.ts";
import { parseElements } from "./stations.ts";
import type { OverpassElement, Station } from "./types.ts";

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

  it("aynı otoparktaki farklı operatörleri birbirine karıştırmaz", () => {
    const zes = station({
      id: "node/10",
      name: "ZES AVM",
      lat: 41.0037,
      lon: 29.0712,
      operator: "ZES",
      maxKw: 22,
    });
    const sc = station({
      id: "sc/10",
      name: "Istanbul Asia",
      lat: 41.0038,
      lon: 29.0713,
      operator: "Tesla",
      supercharger: true,
      maxKw: 250,
      points: 8,
    });
    const esarj = station({
      id: "epdk/10",
      name: "Eşarj AVM",
      lat: 41.00375,
      lon: 29.07125,
      operator: "Eşarj",
      maxKw: 120,
    });
    const merged = mergeStations([zes], [sc, esarj], 120);
    expect(merged.map((item) => item.id)).toEqual(["node/10", "sc/10", "epdk/10"]);
    expect(merged[0]?.supercharger).toBe(false);
    expect(merged[0]?.maxKw).toBe(22);
  });

  it("İstanbul yedek verisiyle Supercharger anlık görüntüsü çift iğne üretmez", () => {
    const fallback = JSON.parse(
      readFileSync(new URL("../public/data/istanbul-fallback.json", import.meta.url), "utf8"),
    ) as { elements: OverpassElement[] };
    const snapshot = JSON.parse(
      readFileSync(new URL("../public/data/superchargers-tr.json", import.meta.url), "utf8"),
    ) as { stations: CompactStation[] };
    const osm = parseElements(fallback.elements);
    const sc = snapshot.stations
      .map(compactToStation)
      .filter((s) => Math.abs(s.lat - 41.015) < 0.25 && Math.abs(s.lon - 28.979) < 0.35);
    const merged = mergeStations(osm, sc);
    const asia = merged.filter((s) => /asia/i.test(s.name) && s.supercharger);
    expect(asia).toHaveLength(1);
  });
});
