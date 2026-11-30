import type {
  Connector,
  ConnectorKind,
  Filters,
  OverpassElement,
  Station,
} from "./types.ts";

const KIND_RANK: Record<ConnectorKind, number> = {
  ccs: 0,
  chademo: 1,
  tesla: 2,
  type2: 3,
  type1: 4,
  other: 5,
};

const SOCKET_RULES: { test: (key: string) => boolean; kind: ConnectorKind; label: string }[] = [
  { test: (k) => k.startsWith("socket:type2_combo") || k.startsWith("socket:ccs"), kind: "ccs", label: "CCS" },
  { test: (k) => k.includes("chademo"), kind: "chademo", label: "CHAdeMO" },
  { test: (k) => k.includes("nacs") || k.includes("tesla"), kind: "tesla", label: "Tesla" },
  {
    test: (k) => k === "socket:type2" || k.startsWith("socket:type2_cable") || k.startsWith("socket:type2:"),
    kind: "type2",
    label: "Type 2",
  },
  { test: (k) => k.startsWith("socket:type1"), kind: "type1", label: "Type 1" },
];

type Bucket = Connector;

export function parseElements(elements: OverpassElement[]): Station[] {
  const stations: Station[] = [];
  const seen = new Set<string>();
  for (const element of elements) {
    const station = parseElement(element);
    if (!station || seen.has(station.id)) continue;
    seen.add(station.id);
    stations.push(station);
  }
  return stations;
}

export function parseElement(element: OverpassElement): Station | null {
  const tags = element.tags ?? {};
  if (tags.amenity && tags.amenity !== "charging_station") return null;
  if (tags.disused === "yes" || tags.abandoned === "yes") return null;
  if (tags.access === "no") return null;

  const blob = `${tags.name ?? ""} ${tags.description ?? ""}`;
  if (/akülü sandalye|tekerlekli sandalye|wheelchair/i.test(blob)) return null;

  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (lat == null || lon == null || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const connectors = readConnectors(tags);
  const estimate = estimateAcKw(tags.voltage, tags.amperage);
  if (estimate) applyEstimate(connectors, estimate, tags.capacity);

  let maxKw: number | null = null;
  let maxKwEstimated = false;
  for (const connector of connectors) {
    if (connector.kw == null) continue;
    if (maxKw == null || connector.kw > maxKw) {
      maxKw = connector.kw;
      maxKwEstimated = connector.estimated;
    }
  }

  const ident = [tags.name, tags.operator, tags.brand, tags.network, tags.short_name]
    .filter(Boolean)
    .join(" ");
  const tesla = /tesla/i.test(ident) || Boolean(tags["ref:tesla"]);
  const hasFastDc = connectors.some((c) => (c.kind === "ccs" || c.kind === "tesla") && (c.kw == null || c.kw >= 50));
  const supercharger = /supercharger/i.test(ident) || (tesla && hasFastDc && (maxKw == null || maxKw >= 50));

  const socketSum = connectors.reduce((sum, c) => sum + c.count, 0);
  const capacity = parseCount(tags.capacity);
  const points = Math.max(socketSum, capacity) || null;

  const operatorRaw = tags.operator || tags.brand || tags.network || "Operatör bilinmiyor";
  const operator = cleanOperator(operatorRaw);
  const name = (tags.name || operator || "Şarj istasyonu").replace(/\s+/g, " ").trim();

  const planned = tags.proposed === "yes";

  return {
    id: `${element.type}/${element.id}`,
    lat,
    lon,
    name,
    operator,
    supercharger,
    connectors,
    maxKw,
    maxKwEstimated,
    points,
    status: planned ? "planned" : "unknown",
    fee: tags.fee === "yes" ? "yes" : tags.fee === "no" ? "no" : "unknown",
    hours: hoursLabel(tags.opening_hours),
    access: accessLabel(tags.access),
    address: addressLabel(tags),
    website: websiteLabel(tags.website),
  };
}

export function matchesFilter(station: Station, filters: Filters): boolean {
  if (filters.superchargerOnly && !station.supercharger) return false;
  if (filters.connector !== "all" && !station.connectors.some((c) => c.kind === filters.connector)) return false;
  if (filters.minKw > 0 && (station.maxKw == null || station.maxKw + 0.05 < filters.minKw)) return false;
  return true;
}

export function pinClass(station: Station): string {
  if (station.supercharger) return "pin-sc";
  if (station.maxKw == null) return "pin-unknown";
  if (station.maxKw >= 150) return "pin-fast";
  if (station.maxKw >= 50) return "pin-mid";
  return "pin-ac";
}

export function pinText(station: Station): string {
  if (station.maxKw == null) return station.supercharger ? "SC" : "?";
  return String(Math.round(station.maxKw));
}

export function connectorSummary(station: Station): string {
  if (station.connectors.length === 0) return "Soket bilgisi yok";
  return station.connectors.map((c) => c.label).join(", ");
}

function readConnectors(tags: Record<string, string>): Connector[] {
  const buckets = new Map<ConnectorKind, Bucket>();
  for (const [key, value] of Object.entries(tags)) {
    if (!key.startsWith("socket:") || key.split(":").length !== 2) continue;
    const rule = SOCKET_RULES.find((candidate) => candidate.test(key));
    const kind = rule?.kind ?? "other";
    const label = rule?.label ?? "Diğer";
    const count = parseCount(value);
    if (count <= 0) continue;
    const kw = parseKw(tags[`${key}:output`]);
    const current = buckets.get(kind);
    if (!current) {
      buckets.set(kind, { kind, label, count, kw, estimated: false });
      continue;
    }
    current.count += count;
    if (kw != null && (current.kw == null || kw > current.kw)) current.kw = kw;
  }
  return [...buckets.values()].sort((a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind]);
}

function applyEstimate(connectors: Connector[], kw: number, capacity: string | undefined): void {
  const type2 = connectors.find((c) => c.kind === "type2" && c.kw == null);
  if (type2) {
    type2.kw = kw;
    type2.estimated = true;
    return;
  }
  if (connectors.some((c) => c.kw != null)) return;
  if (connectors.length === 0) {
    connectors.push({
      kind: "type2",
      label: "Type 2",
      count: parseCount(capacity) || 1,
      kw,
      estimated: true,
    });
  }
}

function estimateAcKw(voltageRaw: string | undefined, ampRaw: string | undefined): number | null {
  const voltage = parseNumber(voltageRaw);
  const amperage = parseNumber(ampRaw);
  if (voltage == null || amperage == null) return null;
  if (voltage < 100 || voltage > 1000 || amperage < 6 || amperage > 500) return null;
  const kw = voltage >= 380 ? (voltage * amperage * Math.sqrt(3)) / 1000 : (voltage * amperage) / 1000;
  if (kw < 1 || kw > 100) return null;
  return Math.round(kw * 10) / 10;
}

function parseCount(raw: string | undefined): number {
  if (!raw) return 0;
  const text = raw.trim().toLowerCase();
  if (text === "yes" || text === "true") return 1;
  if (text === "no" || text === "false") return 0;
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function parseNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const nums = raw.match(/\d+(?:[.,]\d+)?/g);
  if (!nums) return null;
  const values = nums
    .map((n) => Number.parseFloat(n.replace(",", ".")))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 1000);
  if (values.length === 0) return null;
  return Math.max(...values);
}

function parseKw(raw: string | undefined): number | null {
  if (!raw) return null;
  const values: number[] = [];
  for (const match of raw.matchAll(/(\d+(?:[.,]\d+)?)\s*(mw|kw|w)?(?![a-z])/gi)) {
    const base = Number.parseFloat((match[1] ?? "").replace(",", "."));
    if (!Number.isFinite(base) || base <= 0) continue;
    const unit = (match[2] ?? "kw").toLowerCase();
    const kw = unit === "w" ? base / 1000 : unit === "mw" ? base * 1000 : base;
    if (kw > 0 && kw < 1000) values.push(kw);
  }
  if (values.length === 0) return null;
  return Math.round(Math.max(...values) * 100) / 100;
}

function cleanOperator(raw: string): string {
  return raw.replace(/, Inc\.?$/i, "").replace(/\s+/g, " ").trim();
}

function hoursLabel(raw: string | undefined): string | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!text) return null;
  if (text === "24/7" || text === "Mo-Su 00:00-24:00") return "24 saat";
  return text;
}

function accessLabel(raw: string | undefined): string | null {
  if (!raw) return null;
  switch (raw.toLowerCase()) {
    case "yes":
    case "public":
    case "permissive":
      return null;
    case "customers":
      return "Müşterilere açık";
    case "private":
      return "Özel alan";
    case "permit":
      return "İzin gerekli";
    default:
      return null;
  }
}

function addressLabel(tags: Record<string, string>): string | null {
  const street = [tags["addr:street"], tags["addr:housenumber"]].filter(Boolean).join(" ");
  const parts = [street, tags["addr:neighbourhood"], tags["addr:suburb"] || tags["addr:district"], tags["addr:city"]]
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(", ") : null;
}

function websiteLabel(raw: string | undefined): string | null {
  if (!raw) return null;
  const text = raw.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  return text;
}
