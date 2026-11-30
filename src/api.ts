import { EMPTY_TTL_MS, FRESH_TTL_MS, lookupCache, storeCache } from "./cache.ts";
import { distanceMeters } from "./geo.ts";
import { compactToStation, mergeStations, type CompactStation } from "./merge.ts";
import { parseElements } from "./stations.ts";
import type { OverpassElement, Station } from "./types.ts";

const MIRRORS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
];

const FALLBACK = { lat: 41.015, lon: 28.979, radius: 22_000, url: "./data/istanbul-fallback.json" };

export type LoadResult = {
  stations: Station[];
  stale: boolean;
  notice: string | null;
  radius: number;
};

type Hooks = {
  onProgress?: (message: string) => void;
  onPreview?: (result: LoadResult) => void;
};

type OverpassResponse = {
  elements?: OverpassElement[];
  remark?: string;
};

export class StationFetchError extends Error {
  readonly kind: "rate" | "timeout" | "network";

  constructor(kind: "rate" | "timeout" | "network", message: string) {
    super(message);
    this.name = "StationFetchError";
    this.kind = kind;
  }
}

export async function loadStations(lat: number, lon: number, radius: number, hooks?: Hooks): Promise<LoadResult> {
  const cached = await lookupCache(lat, lon, radius);
  const withExtras = async (stations: Station[]) => mergeStations(stations, await extrasNear(lat, lon, radius));
  if (cached?.fresh) {
    return { stations: await withExtras(cached.record.stations), stale: false, notice: null, radius: cached.record.radius };
  }
  if (cached && cached.record.stations.length > 0) {
    hooks?.onPreview?.({
      stations: await withExtras(cached.record.stations),
      stale: true,
      notice: null,
      radius: cached.record.radius,
    });
  }

  try {
    const elements = await fetchLive(lat, lon, radius, hooks?.onProgress);
    const stations = mergeStations(parseElements(elements), await extrasNear(lat, lon, radius));
    await storeCache({
      lat,
      lon,
      radius,
      at: Date.now(),
      ttl: stations.length > 0 ? FRESH_TTL_MS : EMPTY_TTL_MS,
      stations,
    });
    return { stations, stale: false, notice: null, radius };
  } catch (error) {
    if (cached && cached.record.stations.length > 0) {
      const busy = error instanceof StationFetchError && (error.kind === "rate" || error.kind === "timeout");
      return {
        stations: await withExtras(cached.record.stations),
        stale: true,
        notice: busy
          ? "Veri sunucusu meşgul veya zaman aşımına uğradı. Kayıtlı liste gösteriliyor."
          : "Canlı veri alınamadı. Kayıtlı liste gösteriliyor.",
        radius: cached.record.radius,
      };
    }
    const extras = await extrasNear(lat, lon, radius);
    if (distanceMeters(lat, lon, FALLBACK.lat, FALLBACK.lon) <= 30_000) {
      const fallback = await loadFallback();
      if (fallback.length > 0 || extras.length > 0) {
        return {
          stations: mergeStations(fallback, extras),
          stale: true,
          notice: "Canlı veri alınamadı. Kayıtlı liste gösteriliyor.",
          radius: FALLBACK.radius,
        };
      }
    }
    if (extras.length > 0) {
      return {
        stations: extras,
        stale: true,
        notice: "Canlı harita verisi alınamadı. Paketlenmiş Supercharger listesi gösteriliyor.",
        radius,
      };
    }
    throw new Error("Şarj verisi alınamadı. Sunucu meşgul olabilir; biraz sonra tekrar deneyin.");
  }
}

async function fetchLive(
  lat: number,
  lon: number,
  radius: number,
  onProgress?: (message: string) => void,
): Promise<OverpassElement[]> {
  const query = overpassQuery(lat, lon, radius);
  let last = new StationFetchError("network", "yanıt yok");
  for (const [index, url] of MIRRORS.entries()) {
    if (!url) continue;
    if (index > 0) onProgress?.("Sunucu yanıt vermedi, yedek sunucu deneniyor…");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      return await fetchMirror(url, query, controller.signal);
    } catch (error) {
      last = error instanceof StationFetchError ? error : new StationFetchError("network", "bağlantı");
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}

function overpassQuery(lat: number, lon: number, radius: number): string {
  const around = `${Math.round(radius)},${lat.toFixed(5)},${lon.toFixed(5)}`;
  return `[out:json][timeout:25];(node["amenity"="charging_station"](around:${around});way["amenity"="charging_station"](around:${around}););out center;`;
}

async function fetchMirror(url: string, query: string, signal: AbortSignal): Promise<OverpassElement[]> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ data: query }),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new StationFetchError("timeout", "zaman aşımı");
    }
    throw new StationFetchError("network", "bağlantı");
  }
  if (!response.ok) {
    const kind = response.status === 429 || response.status === 502 || response.status === 503 || response.status === 504
      ? "rate"
      : "network";
    throw new StationFetchError(kind, `sunucu ${response.status}`);
  }
  const data = (await response.json()) as OverpassResponse;
  if (!Array.isArray(data.elements)) throw new StationFetchError("rate", data.remark || "boş yanıt");
  if (data.elements.length === 0 && data.remark && /rate|timeout|busy|runtime/i.test(data.remark)) {
    throw new StationFetchError("rate", data.remark);
  }
  return data.elements;
}

const EXTRA_FILES = ["./data/superchargers-tr.json", "./data/ulasav.json"];
let extrasPromise: Promise<Station[]> | null = null;

async function extrasNear(lat: number, lon: number, radius: number): Promise<Station[]> {
  const extras = await loadExtras();
  return extras.filter((station) => distanceMeters(lat, lon, station.lat, station.lon) <= radius + 400);
}

function loadExtras(): Promise<Station[]> {
  if (!extrasPromise) {
    extrasPromise = (async () => {
      const stations: Station[] = [];
      for (const url of EXTRA_FILES) {
        try {
          const response = await fetch(url);
          if (!response.ok) continue;
          const data = (await response.json()) as { stations?: CompactStation[] };
          for (const item of data.stations ?? []) stations.push(compactToStation(item));
        } catch {
          // Eksik dosya uygulamayı durdurmaz.
        }
      }
      return stations;
    })();
  }
  return extrasPromise;
}

async function loadFallback(): Promise<Station[]> {
  try {
    const response = await fetch(FALLBACK.url);
    if (!response.ok) return [];
    const data = (await response.json()) as OverpassResponse;
    return Array.isArray(data.elements) ? parseElements(data.elements) : [];
  } catch {
    return [];
  }
}
