export type ConnectorKind = "ccs" | "chademo" | "tesla" | "type2" | "type1" | "other";

export type Connector = {
  kind: ConnectorKind;
  label: string;
  count: number;
  kw: number | null;
  estimated: boolean;
};

export type StationStatus = "planned" | "unknown";

export type Station = {
  id: string;
  lat: number;
  lon: number;
  name: string;
  operator: string;
  supercharger: boolean;
  connectors: Connector[];
  maxKw: number | null;
  maxKwEstimated: boolean;
  points: number | null;
  status: StationStatus;
  fee: "yes" | "no" | "unknown";
  hours: string | null;
  access: string | null;
  address: string | null;
  website: string | null;
};

export type PowerFilter = 0 | 50 | 100 | 150;
export type ConnectorFilter = "all" | "ccs" | "type2" | "chademo";

export type Filters = {
  minKw: PowerFilter;
  connector: ConnectorFilter;
  superchargerOnly: boolean;
};

export type PlaceSource = "geo" | "city" | "search" | "map" | "default";

export type Place = {
  lat: number;
  lon: number;
  label: string;
  source: PlaceSource;
};

export type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

export type NearbyStation = Station & { distance: number };
