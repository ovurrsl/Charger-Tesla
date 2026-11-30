import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { formatDistance, formatKw, navigationUrl } from "./geo.ts";
import { matchesFilter, parseElement, parseElements, pinClass } from "./stations.ts";
import type { Filters, OverpassElement } from "./types.ts";

const all: Filters = { minKw: 0, connector: "all", superchargerOnly: false };

describe("istasyon ayrıştırma", () => {
  it("Tesla Supercharger kaydını CCS ve 250 kW olarak okur", () => {
    const station = parseElement({
      type: "node",
      id: 10276639438,
      lat: 41.0037399,
      lon: 29.0712518,
      tags: {
        amenity: "charging_station",
        brand: "Tesla",
        capacity: "8",
        fee: "yes",
        name: "Istanbul Asia Supercharger",
        opening_hours: "Mo-Su 10:00-22:00",
        operator: "Tesla",
        "socket:type2_combo": "8",
        "socket:type2_combo:output": "250 kW",
      },
    });
    expect(station).not.toBeNull();
    expect(station?.supercharger).toBe(true);
    expect(station?.maxKw).toBe(250);
    expect(station?.maxKwEstimated).toBe(false);
    expect(station?.points).toBe(8);
    expect(station?.connectors.map((c) => c.kind)).toEqual(["ccs"]);
    expect(station?.fee).toBe("yes");
    expect(pinClass(station!)).toBe("pin-sc");
    expect(matchesFilter(station!, { ...all, minKw: 150, superchargerOnly: true, connector: "ccs" })).toBe(true);
    expect(matchesFilter(station!, { ...all, connector: "type2" })).toBe(false);
  });

  it("voltaj ve akımdan Type 2 gücünü tahmin eder", () => {
    const station = parseElement({
      type: "node",
      id: 1,
      lat: 41.1,
      lon: 29,
      tags: {
        amenity: "charging_station",
        name: "Levent Voltrun",
        operator: "VOLTRUN",
        capacity: "5",
        fee: "yes",
        opening_hours: "24/7",
        voltage: "400",
        amperage: "32",
        "socket:type2": "5",
      },
    });
    expect(station?.supercharger).toBe(false);
    expect(station?.connectors[0]?.kind).toBe("type2");
    expect(station?.connectors[0]?.estimated).toBe(true);
    expect(station?.maxKw).toBeGreaterThan(20);
    expect(station?.maxKw).toBeLessThan(24);
    expect(station?.hours).toBe("24 saat");
    expect(formatKw(station!.maxKw!, true)).toMatch(/^≈22 kW$/);
    expect(matchesFilter(station!, { ...all, minKw: 50 })).toBe(false);
    expect(pinClass(station!)).toBe("pin-ac");
  });

  it("planlanan, kapalı ve tekerlekli sandalye kayıtlarını ayırır", () => {
    const planned = parseElement({
      type: "node",
      id: 2,
      lat: 41,
      lon: 29,
      tags: { amenity: "charging_station", name: "Tesla Supercharger", proposed: "yes", operator: "Tesla, Inc." },
    });
    expect(planned?.status).toBe("planned");
    expect(planned?.operator).toBe("Tesla");
    expect(planned?.supercharger).toBe(true);

    expect(
      parseElement({
        type: "node",
        id: 3,
        lat: 41,
        lon: 29,
        tags: { amenity: "charging_station", disused: "yes" },
      }),
    ).toBeNull();
    expect(
      parseElement({
        type: "node",
        id: 4,
        lat: 41,
        lon: 29,
        tags: { amenity: "charging_station", name: "Akülü Sandalye Şarj İstasyonu" },
      }),
    ).toBeNull();
  });

  it("CHAdeMO ve yes biçimli soket sayısını okur", () => {
    const station = parseElement({
      type: "node",
      id: 5,
      lat: 41,
      lon: 29,
      tags: {
        amenity: "charging_station",
        name: "Karma",
        operator: "ZES",
        "socket:chademo": "yes",
        "socket:chademo:output": "50 kW",
        "socket:type2_combo": "2",
        "socket:type2_combo:output": "120 kW",
      },
    });
    expect(station?.connectors.map((c) => c.kind)).toEqual(["ccs", "chademo"]);
    expect(station?.maxKw).toBe(120);
    expect(matchesFilter(station!, { ...all, connector: "chademo", minKw: 100 })).toBe(true);
    expect(matchesFilter(station!, { ...all, superchargerOnly: true })).toBe(false);
  });

  it("watt (W) biçimli güç değerlerini kW'a çevirir", () => {
    const ac = parseElement({
      type: "node",
      id: 6,
      lat: 41,
      lon: 29,
      tags: {
        amenity: "charging_station",
        name: "Watt Test",
        "socket:type2": "2",
        "socket:type2:output": "22000 W",
      },
    });
    expect(ac?.maxKw).toBe(22);

    const tiny = parseElement({
      type: "node",
      id: 7,
      lat: 41,
      lon: 29,
      tags: {
        amenity: "charging_station",
        name: "Düşük Güç",
        "socket:type2": "1",
        "socket:type2:output": "500 W",
      },
    });
    expect(tiny?.maxKw).toBe(0.5);
    expect(matchesFilter(tiny!, { ...all, minKw: 50 })).toBe(false);
  });

  it("İstanbul yedek listesinde gerçek ağlar vardır", () => {
    const raw = JSON.parse(
      readFileSync(new URL("../public/data/istanbul-fallback.json", import.meta.url), "utf8"),
    ) as { elements: OverpassElement[] };
    const stations = parseElements(raw.elements);
    expect(stations.length).toBeGreaterThan(30);
    expect(stations.some((s) => s.supercharger && (s.maxKw ?? 0) >= 150)).toBe(true);
    const operators = stations.map((s) => s.operator.toLowerCase()).join(" ");
    expect(operators).toMatch(/zes/);
    expect(operators).toMatch(/eşarj|esarj/);
    expect(operators).toMatch(/tesla/);
  });
});

describe("mesafe ve navigasyon", () => {
  it("mesafeyi Türkçe biçimler", () => {
    expect(formatDistance(420)).toMatch(/420 m/);
    expect(formatDistance(4200)).toMatch(/4[,.]2 km/);
  });

  it("Google Maps rota bağlantısı koordinat taşır", () => {
    const url = navigationUrl(41.026522, 29.127645);
    expect(url).toContain("destination=41.026522%2C29.127645");
    expect(url).toContain("travelmode=driving");
  });
});
