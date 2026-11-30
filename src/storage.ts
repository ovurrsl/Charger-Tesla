import type { Filters, Place } from "./types.ts";

const FILTER_KEY = "sarjistasyonu.filters.v1";
const PLACE_KEY = "sarjistasyonu.place.v1";
const RECENT_KEY = "sarjistasyonu.recent.v1";
const LIST_KEY = "sarjistasyonu.list.v1";

export type RecentPlace = { label: string; lat: number; lon: number };

export const DEFAULT_FILTERS: Filters = {
  minKw: 0,
  connector: "all",
  superchargerOnly: false,
};

export function loadFilters(): Filters {
  const parsed = readJson<Partial<Filters>>(FILTER_KEY);
  if (!parsed) return { ...DEFAULT_FILTERS };
  const minKw = parsed.minKw === 50 || parsed.minKw === 100 || parsed.minKw === 150 ? parsed.minKw : 0;
  const connector =
    parsed.connector === "ccs" || parsed.connector === "type2" || parsed.connector === "chademo"
      ? parsed.connector
      : "all";
  return { minKw, connector, superchargerOnly: Boolean(parsed.superchargerOnly) };
}

export function saveFilters(filters: Filters): void {
  writeJson(FILTER_KEY, filters);
}

export function loadPlace(): Place | null {
  const parsed = readJson<Partial<Place>>(PLACE_KEY);
  if (!parsed || typeof parsed.lat !== "number" || typeof parsed.lon !== "number") return null;
  if (parsed.lat < -90 || parsed.lat > 90 || parsed.lon < -180 || parsed.lon > 180) return null;
  const source = parsed.source === "city" || parsed.source === "search" || parsed.source === "map" ? parsed.source : "search";
  const label = typeof parsed.label === "string" && parsed.label.trim() ? parsed.label.trim().slice(0, 80) : "Kayıtlı yer";
  return { lat: parsed.lat, lon: parsed.lon, label, source };
}

export function savePlace(place: Place): void {
  if (place.source === "geo" || place.source === "default") return;
  writeJson(PLACE_KEY, place);
}

export function loadRecent(): RecentPlace[] {
  const parsed = readJson<RecentPlace[]>(RECENT_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item) => item && typeof item.label === "string" && typeof item.lat === "number" && typeof item.lon === "number")
    .slice(0, 6);
}

export function rememberPlace(place: Place): void {
  if (place.source !== "city" && place.source !== "search") return;
  const label = place.label.trim().slice(0, 64);
  if (!label) return;
  const next = [{ label, lat: place.lat, lon: place.lon }, ...loadRecent().filter((item) => item.label !== label)].slice(0, 6);
  writeJson(RECENT_KEY, next);
}

export function loadListOpen(): boolean {
  try {
    return localStorage.getItem(LIST_KEY) !== "0";
  } catch {
    return true;
  }
}

export function saveListOpen(open: boolean): void {
  try {
    localStorage.setItem(LIST_KEY, open ? "1" : "0");
  } catch {
    // Gizli pencerede tercih bu oturumla sınırlı kalır.
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Gizli pencere veya dolu depo: bu oturum yine çalışır.
  }
}
