import { distanceMeters } from "./geo.ts";
import type { Station } from "./types.ts";

export type CompactStation = {
  id: string;
  name: string;
  lat: number;
  lon: number;
  kw: number | null;
  points: number | null;
  status: "open" | "planned";
  operator: string;
  address: string | null;
  sockets: "ccs" | "type2" | "chademo" | "other";
  website: string | null;
};

const SOCKET_LABEL = { ccs: "CCS", type2: "Type 2", chademo: "CHAdeMO", other: "Diğer" } as const;

export function compactToStation(item: CompactStation): Station {
  const kind = item.sockets;
  return {
    id: item.id,
    lat: item.lat,
    lon: item.lon,
    name: item.name,
    operator: item.operator,
    supercharger: item.operator.toLowerCase().includes("tesla") || item.id.startsWith("sc/"),
    connectors:
      item.points || item.kw
        ? [
            {
              kind: kind === "other" ? "other" : kind,
              label: SOCKET_LABEL[kind],
              count: item.points ?? 1,
              kw: item.kw,
              estimated: false,
            },
          ]
        : [],
    maxKw: item.kw,
    maxKwEstimated: false,
    points: item.points,
    status: item.status === "planned" ? "planned" : "unknown",
    fee: "yes",
    hours: null,
    access: null,
    address: item.address,
    website: item.website,
  };
}

/** Nearby duplicates collapse to one pin. The idea matches ev-mapping's auto merge, without copying that project. */
export function mergeStations(base: Station[], extras: Station[], meters = 120): Station[] {
  const pairs: { baseIndex: number; extraIndex: number; distance: number }[] = [];
  base.forEach((station, baseIndex) => {
    extras.forEach((extra, extraIndex) => {
      if (!compatible(station, extra)) return;
      const limit = matchRadius(station, extra, meters);
      const distance = distanceMeters(station.lat, station.lon, extra.lat, extra.lon);
      if (distance <= limit) pairs.push({ baseIndex, extraIndex, distance });
    });
  });
  pairs.sort((a, b) => a.distance - b.distance);
  const usedBase = new Set<number>();
  const usedExtra = new Set<number>();
  const enriched = new Map<number, Station>();
  for (const pair of pairs) {
    if (usedBase.has(pair.baseIndex) || usedExtra.has(pair.extraIndex)) continue;
    usedBase.add(pair.baseIndex);
    usedExtra.add(pair.extraIndex);
    const current = enriched.get(pair.baseIndex) ?? base[pair.baseIndex];
    const extra = extras[pair.extraIndex];
    if (current && extra) enriched.set(pair.baseIndex, enrich(current, extra));
  }
  const merged = base.map((station, index) => enriched.get(index) ?? station);
  extras.forEach((extra, index) => {
    if (usedExtra.has(index)) return;
    const covered = base.some(
      (station) =>
        compatible(station, extra) &&
        distanceMeters(station.lat, station.lon, extra.lat, extra.lon) <= matchRadius(station, extra, meters),
    );
    if (!covered) merged.push(extra);
  });
  return merged;
}

function matchRadius(a: Station, b: Station, meters: number): number {
  return a.supercharger && b.supercharger ? Math.round(meters * 1.75) : meters;
}

function compatible(base: Station, extra: Station): boolean {
  const baseOp = normalizeOperator(base.operator);
  const extraOp = normalizeOperator(extra.operator);
  if (base.supercharger !== extra.supercharger) {
    if (extra.supercharger) {
      if (baseOp.includes("tesla")) return true;
      return baseOp === "" && (base.maxKw == null || base.maxKw >= 50);
    }
    return extraOp.includes("tesla");
  }
  if (!baseOp || !extraOp) return true;
  return baseOp.includes(extraOp) || extraOp.includes(baseOp);
}

function normalizeOperator(raw: string): string {
  const cleaned = raw
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i")
    .replace(/[^a-z0-9]+/g, "");
  if (!cleaned || cleaned === "operatorbilinmiyor") return "";
  return cleaned;
}

function enrich(base: Station, extra: Station): Station {
  const maxKw = higher(base.maxKw, extra.maxKw);
  const points = Math.max(base.points ?? 0, extra.points ?? 0) || null;
  return {
    ...base,
    name: preferName(base, extra),
    operator: base.operator === "Operatör bilinmiyor" ? extra.operator : base.operator,
    supercharger: base.supercharger || extra.supercharger,
    maxKw,
    maxKwEstimated: maxKw === base.maxKw ? base.maxKwEstimated : false,
    points,
    connectors: base.connectors.length > 0 ? base.connectors : extra.connectors,
    status: base.status === "unknown" ? extra.status : base.status,
    address: base.address ?? extra.address,
    website: base.website ?? extra.website,
    hours: base.hours ?? extra.hours,
  };
}

function higher(a: number | null, b: number | null): number | null {
  if (a == null) return b;
  if (b == null) return a;
  return Math.max(a, b);
}

function preferName(base: Station, extra: Station): string {
  if (!base.name || base.name === base.operator || base.name === "Şarj istasyonu") return extra.name || base.name;
  return base.name;
}
