import type { Place } from "./types.ts";

export const ISTANBUL: Place = {
  lat: 41.015,
  lon: 28.979,
  label: "İstanbul",
  source: "default",
};

export const CITIES: { name: string; lat: number; lon: number }[] = [
  { name: "İstanbul", lat: 41.015, lon: 28.979 },
  { name: "Ankara", lat: 39.9208, lon: 32.8541 },
  { name: "İzmir", lat: 38.4237, lon: 27.1428 },
  { name: "Bursa", lat: 40.195, lon: 29.06 },
  { name: "Antalya", lat: 36.8969, lon: 30.7133 },
  { name: "Adana", lat: 36.9914, lon: 35.3308 },
  { name: "Konya", lat: 37.8746, lon: 32.4932 },
  { name: "Gaziantep", lat: 37.0662, lon: 37.3833 },
  { name: "Kayseri", lat: 38.7312, lon: 35.4787 },
  { name: "Mersin", lat: 36.8121, lon: 34.6415 },
  { name: "Eskişehir", lat: 39.7767, lon: 30.5206 },
  { name: "Trabzon", lat: 41.0027, lon: 39.7168 },
  { name: "Samsun", lat: 41.2867, lon: 36.33 },
  { name: "Diyarbakır", lat: 37.9144, lon: 40.2306 },
];

export function distanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dp = ((lat2 - lat1) * Math.PI) / 180;
  const dl = ((lon2 - lon1) * Math.PI) / 180;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return "—";
  if (meters < 950) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded.toLocaleString("tr-TR")} m`;
  }
  const km = meters / 1000;
  const digits = km < 10 ? 1 : 0;
  return `${km.toLocaleString("tr-TR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} km`;
}

export function formatKw(kw: number, estimated: boolean): string {
  const shown = estimated && kw >= 10 ? Math.round(kw) : Math.round(kw * 10) / 10;
  const text = shown.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  return `${estimated ? "≈" : ""}${text} kW`;
}

export function formatCoord(lat: number, lon: number): string {
  const ns = lat >= 0 ? "K" : "G";
  const ew = lon >= 0 ? "D" : "B";
  const fmt = (n: number) =>
    Math.abs(n).toLocaleString("tr-TR", { minimumFractionDigits: 5, maximumFractionDigits: 5 });
  return `${fmt(lat)}° ${ns}, ${fmt(lon)}° ${ew}`;
}

/** Google Maps rota bağlantısı. Tesla tarayıcısı bunu navigasyona iletebilir. */
export function navigationUrl(lat: number, lon: number): string {
  const dest = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}&travelmode=driving`;
}

export function radiusForZoom(zoom: number): number {
  if (zoom <= 10) return 40_000;
  if (zoom <= 12) return 18_000;
  if (zoom <= 14) return 10_000;
  return 6_000;
}

export async function searchPlaces(query: string): Promise<{ label: string; lat: number; lon: number }[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("q", query);
  url.searchParams.set("countrycodes", "tr");
  url.searchParams.set("limit", "6");
  const response = await fetch(url, { headers: { "Accept-Language": "tr" } });
  if (!response.ok) throw new Error(String(response.status));
  const data = (await response.json()) as { display_name?: string; lat?: string; lon?: string }[];
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    const lat = Number(item.lat);
    const lon = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    const label = (item.display_name ?? "Sonuç").split(",").slice(0, 3).join(",").trim();
    return [{ label, lat, lon }];
  });
}

export function locate(timeoutMs: number): Promise<Place | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (place: Place | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(place);
    };
    const timer = setTimeout(() => finish(null), timeoutMs + 400);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        finish({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: "Konumunuz",
          source: "geo",
        });
      },
      () => finish(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 120_000 },
    );
  });
}
