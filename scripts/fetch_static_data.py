#!/usr/bin/env python3
"""Build-time snapshots for the static site.

Supercharge.info publishes one worldwide JSON file. The browser can read it
(CORS *) but it is about 6 MB, which is too heavy for a Tesla MCU2. This
script keeps only Turkey and writes a compact file under public/data.

ULASAV/EPDK GeoJSON and CSV are optional. The national portal was not
reachable from the build environment (HTTP 500 / DNS). When it is up,
`python3 scripts/fetch_static_data.py` refreshes public/data/ulasav.json.
"""

from __future__ import annotations

import csv
import io
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "data"
UA = "SarjNoktasi/1.0 (static tesla map; educational)"

SUPERCHARGE_URL = "https://supercharge.info/service/supercharge/allSites"
ULASAV_URLS = [
    "https://ulasav.csb.gov.tr/api/3/action/package_show?id=akillisehirler-elektrikli-arac-sarj-istasyonlar-verileri-c46dfc15",
    "https://data.ibb.gov.tr/dataset/17f75354-1553-4a74-a90f-3a79680343c9/resource/ff424a4c-6478-455c-9bd5-b597a7df7df1/download/sarj_istasyon_soket.csv",
]


def fetch(url: str, timeout: int = 60) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json,text/csv,*/*"})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return response.read()


def superchargers() -> list[dict]:
    payload = json.loads(fetch(SUPERCHARGE_URL))
    stations = []
    for site in payload:
        address = site.get("address") or {}
        if address.get("country") != "Turkey":
            continue
        status = site.get("status") or ""
        if status not in {"OPEN", "CONSTRUCTION"}:
            continue
        gps = site.get("gps") or {}
        lat, lon = gps.get("latitude"), gps.get("longitude")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue
        plugs = site.get("plugs") or {}
        points = int(site.get("stallCount") or plugs.get("ccs2") or 0)
        name = (site.get("name") or "Tesla Supercharger").replace(", Türkiye", "").replace(", Turkey", "").strip()
        street = ", ".join(
            part
            for part in (address.get("street"), address.get("city"), address.get("state"))
            if part
        )
        stations.append(
            {
                "id": f"sc/{site.get('id')}",
                "name": name or "Tesla Supercharger",
                "lat": round(float(lat), 6),
                "lon": round(float(lon), 6),
                "kw": int(site.get("powerKilowatt") or 0) or None,
                "points": points or None,
                "status": "open" if status == "OPEN" else "planned",
                "operator": "Tesla",
                "address": street or None,
                "sockets": "ccs",
                "website": f"https://www.tesla.com/findus/location/supercharger/{site.get('locationId')}"
                if site.get("locationId")
                else None,
            }
        )
    stations.sort(key=lambda item: item["name"])
    return stations


def write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {path} ({path.stat().st_size} bytes, {len(payload.get('stations', []))} stations)")


def ulasav_from_package(raw: bytes) -> list[dict] | None:
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return None
    result = data.get("result") if isinstance(data, dict) else None
    resources = (result or {}).get("resources") if isinstance(result, dict) else None
    if not isinstance(resources, list):
        return None
    stations: list[dict] = []
    for resource in resources:
        url = resource.get("url")
        if not url:
            continue
        fmt = f"{resource.get('format', '')} {url}".lower()
        try:
            body = fetch(url, timeout=90)
        except Exception as error:  # noqa: BLE001 - keep going through resources
            print(f"ulasav resource skipped: {error}", file=sys.stderr)
            continue
        if "json" in fmt or url.endswith(".geojson"):
            stations.extend(stations_from_geojson(body))
        elif "csv" in fmt or url.endswith(".csv"):
            stations.extend(stations_from_csv(body))
    return stations or None


def stations_from_geojson(raw: bytes) -> list[dict]:
    data = json.loads(raw)
    features = data.get("features") if isinstance(data, dict) else data
    if not isinstance(features, list):
        return []
    stations = []
    for index, feature in enumerate(features):
        geometry = feature.get("geometry") or {}
        coords = geometry.get("coordinates") or []
        props = feature.get("properties") or {}
        lon, lat = (coords[0], coords[1]) if len(coords) >= 2 else (None, None)
        station = compact_official(props, lat, lon, index)
        if station:
            stations.append(station)
    return stations


SOCKET_PRIORITY = {"ccs": 3, "chademo": 2, "type2": 1, "other": 0}


def socket_kind(raw: str | None) -> str:
    socket = (raw or "").lower()
    if "ccs" in socket or "combo" in socket:
        return "ccs"
    if "chademo" in socket:
        return "chademo"
    if "type" in socket or "tip 2" in socket or "tip2" in socket:
        return "type2"
    return "other"


def stations_from_csv(raw: bytes) -> list[dict]:
    text = raw.decode("utf-8-sig", errors="replace")
    rows = list(csv.DictReader(io.StringIO(text)))
    grouped: dict[str, dict] = {}
    for index, row in enumerate(rows):
        lat = number(pick(row, "enlem", "lat", "latitude", "y"))
        lon = number(pick(row, "boylam", "lon", "lng", "longitude", "x"))
        if lat is None or lon is None:
            continue
        key = pick(row, "istasyon_no", "istasyonno", "id") or f"{lat:.4f},{lon:.4f}"
        current = grouped.get(key)
        if current is None:
            current = compact_official(row, lat, lon, index)
            if current:
                grouped[key] = current
            continue
        kw = number(pick(row, "soket_gucu", "guc", "kw", "power"))
        if kw and (current["kw"] is None or kw > current["kw"]):
            current["kw"] = kw
        kind = socket_kind(pick(row, "soket_tipi", "soket", "connector"))
        if SOCKET_PRIORITY[kind] > SOCKET_PRIORITY.get(current["sockets"], 0):
            current["sockets"] = kind
        current["points"] = (current["points"] or 0) + 1
    return list(grouped.values())


def compact_official(props: dict, lat, lon, index: int) -> dict | None:
    lat_n = number(lat if lat is not None else pick(props, "enlem", "lat", "latitude"))
    lon_n = number(lon if lon is not None else pick(props, "boylam", "lon", "longitude"))
    if lat_n is None or lon_n is None or not (35 <= lat_n <= 43 and 25 <= lon_n <= 45):
        return None
    name = pick(props, "istasyon_adi", "istasyonadi", "ad", "name", "title") or "Şarj istasyonu"
    operator = pick(props, "marka", "sarj_agi_isletmecisi", "isletmeci", "operator", "brand") or "Operatör bilinmiyor"
    kw = number(pick(props, "soket_gucu", "guc", "kw", "power_kw"))
    kind = socket_kind(pick(props, "soket_tipi", "soket", "connector"))
    return {
        "id": f"epdk/{index}",
        "name": str(name).strip()[:80],
        "lat": round(lat_n, 6),
        "lon": round(lon_n, 6),
        "kw": kw,
        "points": 1,
        "status": "open",
        "operator": str(operator).strip()[:60],
        "address": pick(props, "adres", "address"),
        "sockets": kind,
        "website": None,
    }


def pick(row: dict, *names: str):
    lowered = {str(key).lower(): value for key, value in row.items()}
    for name in names:
        value = lowered.get(name.lower())
        if value not in (None, ""):
            return value
    return None


def number(value):
    if value is None or value == "":
        return None
    try:
        return float(str(value).replace(",", "."))
    except ValueError:
        return None


def try_ulasav() -> None:
    target = OUT / "ulasav.json"
    for url in ULASAV_URLS:
        try:
            raw = fetch(url, timeout=40)
        except Exception as error:  # noqa: BLE001
            print(f"ulasav unavailable: {url} ({error})", file=sys.stderr)
            continue
        stations = ulasav_from_package(raw)
        if stations is None and url.endswith(".csv"):
            stations = stations_from_csv(raw)
        if not stations:
            print(f"ulasav returned nothing useful: {url}", file=sys.stderr)
            continue
        write_json(
            target,
            {
                "source": "ULASAV / İBB açık veri, EPDK şarj istasyonu listesinden. CC BY 4.0 olarak işaretlenen kopya.",
                "license": "CC BY 4.0",
                "stations": stations,
            },
        )
        return
    if target.exists():
        print(f"kept existing {target}")
    else:
        print("ulasav.json not written; portal was unreachable. OSM and Supercharger snapshot still work.")


def main() -> None:
    stations = superchargers()
    write_json(
        OUT / "superchargers-tr.json",
        {
            "source": "supercharge.info community dataset, Turkey subset. Not official Tesla data.",
            "stations": stations,
        },
    )
    try_ulasav()


if __name__ == "__main__":
    main()
