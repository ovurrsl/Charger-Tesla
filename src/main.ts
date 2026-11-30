import "leaflet/dist/leaflet.css";
import "./style.css";
import * as L from "leaflet";
import { MarkerClusterGroup } from "leaflet.markercluster";

import { loadStations, type LoadResult } from "./api.ts";
import { CITIES, ISTANBUL, distanceMeters, formatCoord, formatDistance, formatKw, locate, navigationUrl, radiusForZoom, searchPlaces } from "./geo.ts";
import { connectorSummary, matchesFilter, pinClass, pinText } from "./stations.ts";
import { loadFilters, loadListOpen, loadPlace, loadRecent, rememberPlace, saveFilters, saveListOpen, savePlace } from "./storage.ts";
import type { Filters, NearbyStation, Place } from "./types.ts";

const mapEl = must<HTMLDivElement>("map");
const statusEl = must<HTMLParagraphElement>("status");
const banner = must<HTMLDivElement>("banner");
const bannerText = must<HTMLParagraphElement>("banner-text");
const btnRetry = must<HTMLButtonElement>("btn-retry");
const btnDismiss = must<HTMLButtonElement>("btn-dismiss");
const btnLocate = must<HTMLButtonElement>("btn-locate");
const btnCities = must<HTMLButtonElement>("btn-cities");
const btnList = must<HTMLButtonElement>("btn-list");
const btnScan = must<HTMLButtonElement>("btn-scan");
const btnTesla = must<HTMLButtonElement>("btn-tesla");
const dock = must<HTMLElement>("dock");
const backdrop = must<HTMLDivElement>("backdrop");
const sheetCity = must<HTMLElement>("sheet-city");
const sheetList = must<HTMLElement>("sheet-list");
const cityGrid = must<HTMLDivElement>("city-grid");
const cityResults = must<HTMLDivElement>("city-results");
const recentGrid = must<HTMLDivElement>("recent-grid");
const recentLabel = must<HTMLParagraphElement>("recent-label");
const listClose = must<HTMLButtonElement>("list-close");
const cityQuery = must<HTMLInputElement>("city-q");
const searchForm = must<HTMLFormElement>("search-form");
const searchNote = must<HTMLParagraphElement>("search-note");
const listBody = must<HTMLDivElement>("list-body");
const listSummary = must<HTMLParagraphElement>("list-summary");
const card = must<HTMLElement>("card");
const cardKicker = must<HTMLParagraphElement>("card-kicker");
const cardTitle = must<HTMLHeadingElement>("card-title");
const cardKw = must<HTMLElement>("card-kw");
const cardPoints = must<HTMLElement>("card-points");
const cardDistanceLabel = must<HTMLElement>("card-distance-label");
const cardDistance = must<HTMLElement>("card-distance");
const cardChips = must<HTMLUListElement>("card-chips");
const cardFacts = must<HTMLDListElement>("card-facts");
const cardNav = must<HTMLAnchorElement>("card-nav");
const cardSite = must<HTMLAnchorElement>("card-site");
const cardClose = must<HTMLButtonElement>("card-close");

const map = L.map(mapEl, {
  zoomControl: false,
  minZoom: 5,
  maxZoom: 18,
  worldCopyJump: true,
});
map.attributionControl.setPrefix(false);
L.control.zoom({ position: "topright" }).addTo(map);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  attribution:
    'İstasyonlar ve altlık &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıları',
  maxZoom: 19,
}).addTo(map);

const group = new MarkerClusterGroup({
  showCoverageOnHover: false,
  spiderfyOnMaxZoom: true,
  zoomToBoundsOnClick: true,
  disableClusteringAtZoom: 16,
  maxClusterRadius: 64,
  chunkedLoading: true,
  removeOutsideVisibleBounds: true,
  animate: false,
  spiderfyDistanceMultiplier: 1.8,
  spiderLegPolylineOptions: { color: "#ffffff", weight: 2, opacity: 0.75 },
  clusterLabel: (cluster) => `${cluster.getChildCount()} istasyon`,
  iconCreateFunction: (cluster) =>
    L.divIcon({
      className: "pin-icon",
      html: `<div class="cluster">${cluster.getChildCount()}</div>`,
      iconSize: [64, 64],
      iconAnchor: [32, 32],
    }),
});
// Küme grubunun tipleri Leaflet 2 imzasıyla üretildiği için Leaflet 1.9'da addTo görünmez.
map.addLayer(group as unknown as L.Layer);

let filters: Filters = loadFilters();
let current: Place = ISTANBUL;
let currentRadius = 18_000;
let stations: NearbyStation[] = [];
let selectedId: string | null = null;
let loading = false;
let loadingNote: string | null = null;
let requestSeq = 0;
let navSeq = 0;
let fetchedAt: { lat: number; lon: number; radius: number } | null = null;
let openedAt = 0;
const markerById = new Map<string, L.Marker>();
let radiusCircle: L.Circle | null = null;
let meMarker: L.Marker | null = null;
let lastSearchAt = 0;

paintFilters();
buildCities();
renderRecent();
bind();
setListOpen(loadListOpen(), false);
map.setView([ISTANBUL.lat, ISTANBUL.lon], 12);
void boot();

async function boot(): Promise<void> {
  const params = new URLSearchParams(location.search);
  const qLat = paramNumber(params.get("lat"));
  const qLon = paramNumber(params.get("lon"));
  if (Number.isFinite(qLat) && Number.isFinite(qLon) && Math.abs(qLat) <= 90 && Math.abs(qLon) <= 180) {
    const label = (params.get("ad") || "Seçilen konum").slice(0, 80);
    await goTo({ lat: qLat, lon: qLon, label, source: "search" }, 12);
    return;
  }

  const saved = loadPlace();
  const initial = saved ?? ISTANBUL;
  current = initial;
  map.setView([initial.lat, initial.lon], 12);
  setStatus("Konum aranıyor…");
  const seq = ++navSeq;
  const geo = await locate(4000);
  if (seq !== navSeq) return;
  if (geo) {
    await goTo(geo, 13);
    return;
  }
  await goTo(initial, 12);
}

async function goTo(place: Place, zoom: number): Promise<void> {
  navSeq++;
  current = place;
  savePlace(place);
  if (place.source === "geo") drawMe(place.lat, place.lon);
  rememberPlace(place);
  renderRecent();
  closeCity();
  closeCard();
  map.setView([place.lat, place.lon], zoom);
  await reload(radiusForZoom(zoom));
}

async function reload(radius: number): Promise<void> {
  const seq = ++requestSeq;
  const place = current;
  loading = true;
  loadingNote = null;
  hideBanner();
  btnScan.hidden = true;
  setStatus(`${place.label} · istasyonlar aranıyor…`);
  let used = radius;
  const hooks = {
    onProgress: (message: string) => {
      if (seq !== requestSeq) return;
      loadingNote = message;
      setStatus(`${place.label} · ${message}`);
    },
    onPreview: (preview: LoadResult) => {
      if (seq !== requestSeq) return;
      loadingNote = "kayıtlı liste, güncelleniyor…";
      applyLoaded(preview, place, true);
    },
  };
  try {
    let result = await loadStations(place.lat, place.lon, used, hooks);
    if (seq !== requestSeq) return;
    if (!result.stale && result.stations.length === 0 && Math.max(used, result.radius) < 35_000) {
      loadingNote = "yakında kayıt yok, 35 km deneniyor…";
      setStatus(`${place.label} · ${loadingNote}`);
      used = 35_000;
      result = await loadStations(place.lat, place.lon, used, hooks);
      if (seq !== requestSeq) return;
    }
    applyLoaded(result, place, false);
  } catch (error) {
    if (seq !== requestSeq) return;
    loading = false;
    loadingNote = null;
    stations = [];
    fetchedAt = null;
    render();
    showBanner(error instanceof Error ? error.message : "Şarj verisi alınamadı.", true);
  }
}

function applyLoaded(result: LoadResult, place: Place, preview = false): void {
  loading = preview;
  if (!preview) loadingNote = null;
  currentRadius = result.radius;
  stations = result.stations
    .map((station) => ({
      ...station,
      distance: distanceMeters(place.lat, place.lon, station.lat, station.lon),
    }))
    .sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name, "tr"));
  fetchedAt = { lat: place.lat, lon: place.lon, radius: result.radius };
  drawCircle(place.lat, place.lon, result.radius);
  if (result.notice) showBanner(result.notice, true);
  else hideBanner();
  render();
}

function render(): void {
  const shown = stations.filter((station) => matchesFilter(station, filters));
  drawMarkers(shown);
  drawList(shown);
  setStatus(statusLine(shown.length));
  if (selectedId && !shown.some((station) => station.id === selectedId)) closeCard();
  updateScan();
}

function statusLine(shown: number): string {
  const total = stations.length;
  if (loading) return `${current.label} · ${loadingNote ?? "istasyonlar aranıyor…"}`;
  const km = Math.round(currentRadius / 1000);
  if (total === 0) return `${current.label} · bu çevrede kayıt yok`;
  if (shown === 0) return `${current.label} · filtreye uyan yok`;
  if (shown !== total) return `${current.label} · ${shown} / ${total} istasyon · ${km} km`;
  return `${current.label} · ${total} istasyon · ${km} km`;
}

function drawMarkers(shown: NearbyStation[]): void {
  group.clearLayers();
  markerById.clear();
  const layers: L.Marker[] = [];
  for (const station of shown) {
    const marker = L.marker([station.lat, station.lon], {
      icon: pinIcon(station, station.id === selectedId),
      title: station.name,
      keyboard: true,
    });
    marker.on("click", () => selectStation(station, false));
    markerById.set(station.id, marker);
    layers.push(marker);
  }
  if (layers.length > 0) group.addLayers(layers);
}

function drawList(shown: NearbyStation[]): void {
  listSummary.textContent = current.source === "geo" ? "Mesafe konumunuza göre." : "Mesafe harita merkezine göre.";
  listBody.replaceChildren();
  if (shown.length === 0) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent =
      stations.length === 0
        ? "Bu çevrede kayıtlı istasyon yok. Haritayı kaydırıp Burayı tara düğmesine basın."
        : "Bu filtreye uyan istasyon yok. Güç veya soket seçimini genişletin.";
    listBody.append(empty);
    return;
  }
  for (const station of shown.slice(0, 80)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "station-row";
    button.dataset.id = station.id;
    button.classList.toggle("is-on", station.id === selectedId);
    button.setAttribute("aria-current", station.id === selectedId ? "true" : "false");
    const badge = document.createElement("span");
    badge.className = `row-badge ${pinClass(station)}`;
    badge.textContent = pinText(station);
    const text = document.createElement("span");
    const title = document.createElement("strong");
    title.textContent = station.name;
    const meta = document.createElement("small");
    const planned = station.status === "planned" ? "Planlanan · " : "";
    meta.textContent = `${planned}${station.operator} · ${connectorSummary(station)} · ${formatDistance(station.distance)}`;
    text.append(title, meta);
    button.append(badge, text);
    button.addEventListener("click", () => selectStation(station, true));
    listBody.append(button);
  }
  if (shown.length > 80) {
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = `İlk 80 istasyon listelendi. Haritada ${shown.length} istasyon var.`;
    listBody.append(note);
  }
}

function selectStation(station: NearbyStation, fromList: boolean): void {
  openedAt = performance.now();
  const previous = selectedId;
  selectedId = station.id;
  fillCard(station);
  card.hidden = false;
  closeCity();
  highlightList(station.id);
  if (previous && previous !== station.id) {
    const prevMarker = markerById.get(previous);
    const prevStation = stations.find((item) => item.id === previous);
    if (prevMarker && prevStation) prevMarker.setIcon(pinIcon(prevStation, false));
  }
  const marker = markerById.get(station.id);
  marker?.setIcon(pinIcon(station, true));
  const reveal = () => nudgeIntoView(station);
  if (fromList && marker) group.zoomToShowLayer(marker, reveal);
  else reveal();
}

function fillCard(station: NearbyStation): void {
  card.classList.toggle("is-planned", station.status === "planned");
  cardKicker.className = station.supercharger ? "kicker kicker-sc" : "kicker";
  if (station.supercharger) {
    cardKicker.textContent = station.status === "planned" ? "Planlanan Supercharger" : "Tesla Supercharger";
  } else if (station.name === station.operator) {
    cardKicker.textContent = station.status === "planned" ? "Planlanan" : "Şarj istasyonu";
  } else {
    cardKicker.textContent = station.operator;
  }
  cardTitle.textContent = station.name;
  cardKw.textContent = station.maxKw == null ? "—" : formatKw(station.maxKw, station.maxKwEstimated);
  cardPoints.textContent = station.points == null ? "—" : String(station.points);
  cardDistanceLabel.textContent = current.source === "geo" ? "Mesafe" : "Merkeze";
  cardDistance.textContent = formatDistance(station.distance);

  cardChips.replaceChildren();
  const connectors = station.connectors.length > 0 ? station.connectors : null;
  if (!connectors) {
    const item = document.createElement("li");
    item.textContent = "Soket bilgisi yok";
    cardChips.append(item);
  } else {
    for (const connector of connectors) {
      const item = document.createElement("li");
      const bits = [
        connector.label,
        connector.count > 0 ? String(connector.count) : "",
        connector.kw == null ? "" : formatKw(connector.kw, connector.estimated),
      ].filter(Boolean);
      item.textContent = bits.join(" · ");
      cardChips.append(item);
    }
  }

  const facts: [string, string][] = [
    ["Durum", station.status === "planned" ? "Planlanan, henüz açık olmayabilir" : "Anlık doluluk bilgisi yok"],
    ["Ücret", station.fee === "yes" ? "Ücretli" : station.fee === "no" ? "Ücretsiz" : "Bilinmiyor"],
  ];
  if (station.hours) facts.push(["Saat", station.hours]);
  if (station.access) facts.push(["Erişim", station.access]);
  if (station.address) facts.push(["Adres", station.address]);
  if (station.maxKwEstimated) facts.push(["Güç notu", "Voltaj ve akımdan tahmin edildi"]);
  facts.push(["Koordinat", formatCoord(station.lat, station.lon)]);
  cardFacts.replaceChildren();
  for (const [termText, valueText] of facts) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    term.textContent = termText;
    const value = document.createElement("dd");
    value.textContent = valueText;
    row.append(term, value);
    cardFacts.append(row);
  }

  cardNav.href = navigationUrl(station.lat, station.lon);
  if (station.website) {
    cardSite.hidden = false;
    cardSite.href = station.website;
  } else {
    cardSite.hidden = true;
    cardSite.removeAttribute("href");
  }
}

function closeCard(): void {
  if (card.hidden) return;
  card.hidden = true;
  const previous = selectedId;
  selectedId = null;
  if (!previous) return;
  const marker = markerById.get(previous);
  const station = stations.find((item) => item.id === previous);
  if (marker && station) marker.setIcon(pinIcon(station, false));
  highlightList(null);
}

function nudgeIntoView(station: NearbyStation): void {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const zoom = map.getZoom();
  const cardHeight = card.offsetHeight || Math.round(map.getSize().y * 0.4);
  const shift = Math.round(Math.max(map.getSize().y * 0.18, cardHeight * 0.42));
  const point = map.project([station.lat, station.lon], zoom).add([0, shift]);
  map.panTo(map.unproject(point, zoom), { animate: !reduce });
  updateScan();
}

function pinIcon(station: NearbyStation, selected: boolean): L.DivIcon {
  return L.divIcon({
    className: "pin-icon",
    html: `<div class="pin ${pinClass(station)}${selected ? " is-on" : ""}">${pinText(station)}</div>`,
    iconSize: [64, 64],
    iconAnchor: [32, 32],
  });
}

function drawCircle(lat: number, lon: number, radius: number): void {
  if (!radiusCircle) {
    radiusCircle = L.circle([lat, lon], {
      radius,
      color: "#9ec0ea",
      weight: 1,
      opacity: 0.85,
      fillColor: "#9ec0ea",
      fillOpacity: 0.045,
      interactive: false,
    }).addTo(map);
    return;
  }
  radiusCircle.setLatLng([lat, lon]);
  radiusCircle.setRadius(radius);
}

function drawMe(lat: number, lon: number): void {
  const icon = L.divIcon({
    className: "pin-icon",
    html: '<div class="me"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
  if (!meMarker) {
    meMarker = L.marker([lat, lon], { icon, interactive: false, keyboard: false, zIndexOffset: 900 }).addTo(map);
    return;
  }
  meMarker.setLatLng([lat, lon]);
  meMarker.setIcon(icon);
}

function highlightList(id: string | null): void {
  for (const button of listBody.querySelectorAll<HTMLButtonElement>(".station-row")) {
    const on = button.dataset.id === id;
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-current", on ? "true" : "false");
    if (on) button.scrollIntoView({ block: "nearest" });
  }
}

function updateScan(): void {
  const blocking = !sheetCity.hidden || !card.hidden;
  if (loading || !fetchedAt || blocking) {
    btnScan.hidden = true;
    return;
  }
  const center = map.getCenter();
  const away = distanceMeters(center.lat, center.lng, fetchedAt.lat, fetchedAt.lon);
  btnScan.hidden = away < fetchedAt.radius * 0.45;
}

function openCity(): void {
  closeCard();
  sheetCity.hidden = false;
  backdrop.hidden = false;
  btnCities.setAttribute("aria-expanded", "true");
  updateScan();
}

function closeCity(): void {
  sheetCity.hidden = true;
  backdrop.hidden = true;
  btnCities.setAttribute("aria-expanded", "false");
  updateScan();
}

function setListOpen(open: boolean, persist = true): void {
  sheetList.hidden = !open;
  document.body.classList.toggle("list-open", open);
  btnList.setAttribute("aria-pressed", String(open));
  btnList.setAttribute("aria-expanded", String(open));
  if (persist) saveListOpen(open);
  requestAnimationFrame(() => map.invalidateSize());
}

function paintFilters(): void {
  for (const button of dock.querySelectorAll<HTMLButtonElement>("[data-kw]")) {
    const on = Number(button.dataset.kw) === filters.minKw;
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", String(on));
  }
  for (const button of dock.querySelectorAll<HTMLButtonElement>("[data-conn]")) {
    const on = button.dataset.conn === filters.connector;
    button.classList.toggle("is-on", on);
    button.setAttribute("aria-pressed", String(on));
  }
  btnTesla.classList.toggle("is-on", filters.superchargerOnly);
  btnTesla.setAttribute("aria-pressed", String(filters.superchargerOnly));
}

function buildCities(): void {
  for (const city of CITIES) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = city.name;
    button.addEventListener("click", () => {
      void goTo({ lat: city.lat, lon: city.lon, label: city.name, source: "city" }, 12);
    });
    cityGrid.append(button);
  }
}

function renderRecent(): void {
  const recent = loadRecent();
  recentLabel.hidden = recent.length === 0;
  recentGrid.replaceChildren();
  for (const place of recent) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = place.label;
    button.addEventListener("click", () => {
      void goTo({ lat: place.lat, lon: place.lon, label: place.label, source: "search" }, 13);
    });
    recentGrid.append(button);
  }
}

async function runSearch(): Promise<void> {
  const query = cityQuery.value.trim();
  cityResults.replaceChildren();
  if (Date.now() - lastSearchAt < 1100) {
    searchNote.hidden = false;
    searchNote.textContent = "Kısa bir ara verin, sonra tekrar arayın.";
    return;
  }
  if (query.length < 2) {
    searchNote.hidden = false;
    searchNote.textContent = "En az iki harf yazın.";
    return;
  }
  lastSearchAt = Date.now();
  searchNote.hidden = false;
  searchNote.textContent = "Aranıyor…";
  try {
    const hits = await searchPlaces(query);
    if (hits.length === 0) {
      searchNote.textContent = "Sonuç yok. Alttaki şehirlerden birini seçin.";
      return;
    }
    searchNote.hidden = true;
    for (const hit of hits) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = hit.label;
      button.addEventListener("click", () => {
        void goTo({ lat: hit.lat, lon: hit.lon, label: hit.label, source: "search" }, 13);
      });
      cityResults.append(button);
    }
  } catch {
    searchNote.hidden = false;
    searchNote.textContent = "Arama şu an yapılamadı. Alttaki şehirlerden birini seçin.";
  }
}

function showBanner(text: string, retry: boolean): void {
  bannerText.textContent = text;
  btnRetry.hidden = !retry;
  banner.hidden = false;
}

function hideBanner(): void {
  banner.hidden = true;
}

function setStatus(text: string): void {
  statusEl.textContent = text;
  statusEl.title = text;
}

function bind(): void {
  btnLocate.addEventListener("click", () => {
    void (async () => {
      const seq = ++navSeq;
      setStatus("Konum aranıyor…");
      const place = await locate(8000);
      if (seq !== navSeq) return;
      if (!place) {
        setStatus(`${current.label} · konum alınamadı`);
        showBanner("Konum alınamadı. İzin kapalı olabilir; şehir seçerek devam edin.", false);
        return;
      }
      await goTo(place, 13);
    })();
  });

  btnCities.addEventListener("click", () => {
    if (sheetCity.hidden) openCity();
    else closeCity();
  });
  btnList.addEventListener("click", () => setListOpen(sheetList.hasAttribute("hidden")));
  listClose.addEventListener("click", () => setListOpen(false));
  backdrop.addEventListener("click", closeCity);
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-close='sheet']")) {
    button.addEventListener("click", closeCity);
  }
  cardClose.addEventListener("click", closeCard);
  btnDismiss.addEventListener("click", hideBanner);
  btnRetry.addEventListener("click", () => {
    void reload(radiusForZoom(map.getZoom()));
  });
  btnScan.addEventListener("click", () => {
    navSeq++;
    const center = map.getCenter();
    current = { lat: center.lat, lon: center.lng, label: "Haritadaki bölge", source: "map" };
    savePlace(current);
    void reload(radiusForZoom(map.getZoom()));
  });

  dock.addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest("button");
    if (!button || !dock.contains(button)) return;
    const kw = button.dataset.kw;
    const conn = button.dataset.conn;
    if (kw === "0" || kw === "50" || kw === "100" || kw === "150") filters.minKw = Number(kw) as Filters["minKw"];
    else if (conn === "all" || conn === "ccs" || conn === "type2" || conn === "chademo") filters.connector = conn;
    else if (button === btnTesla) filters.superchargerOnly = !filters.superchargerOnly;
    else return;
    saveFilters(filters);
    paintFilters();
    render();
  });

  searchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    void runSearch();
  });

  cardNav.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const href = cardNav.href;
    const opened = window.open(href, "_blank", "noopener,noreferrer");
    if (!opened) window.location.assign(href);
  });

  map.on("click", () => {
    if (performance.now() - openedAt < 400) return;
    closeCard();
  });
  map.on("moveend", updateScan);
  window.addEventListener("resize", () => map.invalidateSize());
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!card.hidden) closeCard();
    else closeCity();
  });
}

function paramNumber(value: string | null): number {
  if (value == null || value.trim() === "") return Number.NaN;
  return Number(value);
}

function must<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} bulunamadı`);
  return node as T;
}
