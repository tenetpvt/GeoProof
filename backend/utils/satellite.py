"""
Live Satellite Intelligence Engine for CSIDC Land Monitoring.
Integrates:
  1. Copernicus Data Space Ecosystem (CDSE) Sentinel Hub APIs:
     - OAuth2 Client Credentials
     - Catalog API (latest low-cloud Sentinel-2 L2A acquisition metadata)
     - Statistical API (cloud-masked NDVI, NDBI, Built-up %, Vegetation % over plot & perimeter buffer)
     - Process API (Sentinel-2 True Color RGB, NDVI heatmap, NDBI built-up heatmap)
  2. Esri World Imagery Wayback (public keyless historical imagery archive 2014-present)
"""
import json
import math
import os
import threading
import time
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from io import BytesIO
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import requests
from dotenv import load_dotenv
from PIL import Image, ImageDraw

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

CDSE_TOKEN_URL = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token"
CDSE_STATS_URL = "https://sh.dataspace.copernicus.eu/api/v1/statistics"
CDSE_PROCESS_URL = "https://sh.dataspace.copernicus.eu/api/v1/process"
CDSE_CATALOG_URL = "https://sh.dataspace.copernicus.eu/api/v1/catalog/1.0.0/search"
WAYBACK_CONFIG_URL = "https://s3-us-west-2.amazonaws.com/config.maptiles.arcgis.com/waybackconfig.json"

_cache_lock = threading.Lock()
_token_cache: Dict[str, Any] = {"access_token": None, "expires_at": 0.0}
_wayback_cache: Dict[str, Any] = {"fetched_at": 0.0, "before": None, "after": None, "releases": []}
_image_cache: OrderedDict[str, Tuple[float, bytes, str]] = OrderedDict()
MAX_IMAGE_CACHE = 200
IMAGE_CACHE_TTL = 3600


def is_cdse_configured() -> bool:
    return bool(os.getenv("CDSE_CLIENT_ID") and os.getenv("CDSE_CLIENT_SECRET"))


def _get_cdse_token() -> Optional[str]:
    client_id = os.getenv("CDSE_CLIENT_ID")
    client_secret = os.getenv("CDSE_CLIENT_SECRET")
    if not client_id or not client_secret:
        return None

    now = time.time()
    with _cache_lock:
        if _token_cache["access_token"] and now < _token_cache["expires_at"]:
            return _token_cache["access_token"]

    try:
        resp = requests.post(
            CDSE_TOKEN_URL,
            data={
                "grant_type": "client_credentials",
                "client_id": client_id,
                "client_secret": client_secret,
            },
            timeout=15,
        )
        if resp.status_code != 200:
            print(f"CDSE auth failed ({resp.status_code}): {resp.text[:200]}")
            return None
        payload = resp.json()
        token = payload.get("access_token")
        expires_in = int(payload.get("expires_in", 600))
        with _cache_lock:
            _token_cache["access_token"] = token
            _token_cache["expires_at"] = now + max(60, expires_in - 60)
        return token
    except Exception as exc:
        print(f"CDSE auth exception: {exc}")
        return None


def get_wayback_releases() -> Dict[str, Any]:
    """Fetch and cache Esri Wayback release catalog (picks ~2020 baseline & latest release)."""
    now = time.time()
    with _cache_lock:
        if _wayback_cache["before"] and now - _wayback_cache["fetched_at"] < 86400:
            return dict(_wayback_cache)

    fallback = {
        "before": {"release": "10539", "date": "2020-01-08", "title": "World Imagery (Wayback 2020-01-08)"},
        "after": {"release": "12718", "date": "2026-12-17", "title": "World Imagery (Wayback 2026-12-17)"},
        "releases": [],
    }
    try:
        resp = requests.get(WAYBACK_CONFIG_URL, timeout=15)
        if resp.status_code != 200:
            return fallback
        data = resp.json()
        parsed = []
        for rel_id, info in data.items():
            title = info.get("itemTitle", "")
            date_str = ""
            if "Wayback " in title:
                date_str = title.split("Wayback ", 1)[1].rstrip(")")
            parsed.append({"release": str(rel_id), "date": date_str, "title": title})

        parsed.sort(key=lambda r: r["date"])
        if not parsed:
            return fallback

        after_rel = parsed[-1]
        before_rel = next((r for r in parsed if r["date"] >= "2020-01-01"), parsed[0])

        with _cache_lock:
            _wayback_cache.update(
                {
                    "fetched_at": now,
                    "before": before_rel,
                    "after": after_rel,
                    "releases": [
                        parsed[0],
                        before_rel,
                        parsed[len(parsed) // 2],
                        after_rel,
                    ],
                }
            )
            return dict(_wayback_cache)
    except Exception as exc:
        print(f"Wayback config fetch warning: {exc}")
        return fallback


def _prepare_ring(plot) -> List[List[float]]:
    """Return a clean closed [lng, lat] polygon ring for a Plot."""
    ring = []
    if getattr(plot, "coordinates", None):
        try:
            raw = json.loads(plot.coordinates)
            if isinstance(raw, list) and len(raw) >= 3:
                ring = [[float(p[0]), float(p[1])] for p in raw if len(p) >= 2]
        except Exception:
            ring = []

    if len(ring) < 3:
        lat = float(getattr(plot, "center_lat", None) or 21.2514)
        lng = float(getattr(plot, "center_lng", None) or 81.6296)
        area = float(getattr(plot, "allotted_area_sqm", None) or 1500.0)
        side = math.sqrt(max(area, 400.0))
        dlat = (side / 2.0) / 111000.0
        dlng = (side / 2.0) / (111000.0 * max(math.cos(math.radians(lat)), 0.1))
        ring = [
            [lng - dlng, lat - dlat],
            [lng + dlng, lat - dlat],
            [lng + dlng, lat + dlat],
            [lng - dlng, lat + dlat],
        ]

    if ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def _expand_ring(ring: List[List[float]], center_lat: float, center_lng: float, scale: float = 1.35) -> List[List[float]]:
    """Scale ring outward around centroid to inspect surrounding perimeter zone."""
    out = []
    for lng, lat in ring:
        out.append([
            round(center_lng + (lng - center_lng) * scale, 7),
            round(center_lat + (lat - center_lat) * scale, 7),
        ])
    if out and out[0] != out[-1]:
        out.append(out[0])
    return out


def _padded_bbox(ring: List[List[float]], min_pad: float = 0.0012) -> Tuple[float, float, float, float]:
    lngs = [p[0] for p in ring]
    lats = [p[1] for p in ring]
    min_lng, max_lng = min(lngs), max(lngs)
    min_lat, max_lat = min(lats), max(lats)
    span_lng = max(max_lng - min_lng, min_pad)
    span_lat = max(max_lat - min_lat, min_pad)
    pad_lng = max(min_pad, span_lng * 0.65)
    pad_lat = max(min_pad, span_lat * 0.65)
    # Keep roughly 3:2 landscape framing
    if pad_lng / max(pad_lat, 1e-6) < 1.3:
        pad_lng = pad_lat * 1.45
    return (
        min_lng - pad_lng,
        min_lat - pad_lat,
        max_lng + pad_lng,
        max_lat + pad_lat,
    )


def _get_latest_scene_info(token: str, bbox: Tuple[float, float, float, float]) -> Tuple[Optional[str], Optional[float]]:
    """Query CDSE Catalog API for the newest low-cloud Sentinel-2 L2A acquisition."""
    now = datetime.now(timezone.utc)
    start = (now - timedelta(days=90)).strftime("%Y-%m-%dT00:00:00Z")
    end = now.strftime("%Y-%m-%dT23:59:59Z")

    try:
        resp = requests.post(
            CDSE_CATALOG_URL,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json={
                "bbox": [bbox[0], bbox[1], bbox[2], bbox[3]],
                "datetime": f"{start}/{end}",
                "collections": ["sentinel-2-l2a"],
                "limit": 10,
            },
            timeout=15,
        )
        if resp.status_code != 200:
            return None, None
        features = resp.json().get("features", [])
        if not features:
            return None, None

        clear = [f for f in features if (f.get("properties", {}).get("eo:cloud_cover") or 100) <= 25]
        picked = clear[0] if clear else min(
            features, key=lambda f: f.get("properties", {}).get("eo:cloud_cover", 100)
        )
        props = picked.get("properties", {})
        dt = (props.get("datetime") or "")[:10]
        cc = props.get("eo:cloud_cover")
        return dt or None, round(float(cc), 1) if cc is not None else None
    except Exception:
        return None, None


STATS_EVALSCRIPT = """//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "B11", "SCL", "dataMask"] }],
    output: [
      { id: "ndvi", bands: 1 },
      { id: "ndbi", bands: 1 },
      { id: "built", bands: 1 },
      { id: "veg", bands: 1 },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function evaluatePixel(s) {
  let valid = s.dataMask === 1 && ![3, 8, 9, 10, 11].includes(s.SCL);
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 1e-6);
  let ndbi = (s.B11 - s.B08) / (s.B11 + s.B08 + 1e-6);
  let isBuilt = (ndbi > -0.02 && ndvi < 0.28) ? 1.0 : 0.0;
  let isVeg = (ndvi >= 0.30) ? 1.0 : 0.0;
  return {
    ndvi: [ndvi],
    ndbi: [ndbi],
    built: [isBuilt],
    veg: [isVeg],
    dataMask: [valid ? 1 : 0]
  };
}
"""


def _query_cdse_statistics(
    token: str,
    ring: List[List[float]],
    from_iso: str,
    to_iso: str,
    interval: str,
) -> List[Dict[str, Any]]:
    payload = {
        "input": {
            "bounds": {"geometry": {"type": "Polygon", "coordinates": [ring]}},
            "data": [{"type": "sentinel-2-l2a", "dataFilter": {"mosaickingOrder": "leastCC"}}],
        },
        "aggregation": {
            "timeRange": {"from": from_iso, "to": to_iso},
            "aggregationInterval": {"of": interval},
            "resx": 0.00008,
            "resy": 0.00008,
            "evalscript": STATS_EVALSCRIPT,
        },
        "calculations": {"default": {"statistics": {"default": {}}}},
    }
    resp = requests.post(
        CDSE_STATS_URL,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json=payload,
        timeout=25,
    )
    if resp.status_code != 200:
        print(f"CDSE stats error ({resp.status_code}): {resp.text[:250]}")
        return []

    parsed = []
    for entry in resp.json().get("data", []):
        outputs = entry.get("outputs", {})
        ndvi_stats = outputs.get("ndvi", {}).get("bands", {}).get("B0", {}).get("stats", {})
        ndbi_stats = outputs.get("ndbi", {}).get("bands", {}).get("B0", {}).get("stats", {})
        built_stats = outputs.get("built", {}).get("bands", {}).get("B0", {}).get("stats", {})
        veg_stats = outputs.get("veg", {}).get("bands", {}).get("B0", {}).get("stats", {})

        sample_count = ndvi_stats.get("sampleCount") or 0
        no_data = ndvi_stats.get("noDataCount") or 0
        valid_count = max(0, sample_count - no_data)
        if valid_count == 0 or ndvi_stats.get("mean") is None:
            continue

        iv = entry.get("interval", {})
        parsed.append(
            {
                "year": iv.get("from", "")[:4],
                "from": iv.get("from", "")[:10],
                "to": iv.get("to", "")[:10],
                "ndvi": round(float(ndvi_stats["mean"]), 3),
                "ndbi": round(float(ndbi_stats["mean"]), 3),
                "built_pct": round(float(built_stats.get("mean", 0)) * 100.0, 1),
                "veg_pct": round(float(veg_stats.get("mean", 0)) * 100.0, 1),
                "valid_pixels": valid_count,
                "total_pixels": sample_count,
            }
        )
    return parsed


def _compute_verdict(
    plot,
    baseline: Dict[str, Any],
    recent: Dict[str, Any],
    perimeter_built_delta: float,
    unresolved_violations: int = 0,
) -> Tuple[int, str, int, List[str]]:
    """Compute real Reality Score, Verdict, Confidence, and human-readable Findings."""
    built_pct = recent["built_pct"]
    veg_pct = recent["veg_pct"]
    ndvi_delta = round(recent["ndvi"] - baseline["ndvi"], 3)
    ndbi_delta = round(recent["ndbi"] - baseline["ndbi"], 3)
    built_delta = round(built_pct - baseline["built_pct"], 1)

    status_val = plot.status.value if hasattr(plot.status, "value") else str(plot.status)
    findings: List[str] = []
    score = 88

    findings.append(
        f"Current Sentinel-2 footprint shows {built_pct:.1f}% built-up / impervious cover and {veg_pct:.1f}% vegetation cover."
    )
    if abs(built_delta) >= 5.0:
        direction = "increased" if built_delta > 0 else "decreased"
        findings.append(
            f"Built-up cover {direction} by {abs(built_delta):.1f}% compared to {baseline['year']} baseline ({baseline['built_pct']:.1f}%)."
        )
    else:
        findings.append(
            f"Spectral NDBI ({recent['ndbi']:+.3f}) and NDVI ({recent['ndvi']:+.3f}) remain stable vs {baseline['year']} baseline."
        )

    if status_val == "underutilized" or (built_pct < 20.0 and veg_pct > 45.0):
        score -= 22
        findings.append(
            f"Low built-up ratio ({built_pct:.1f}%) with high green cover ({veg_pct:.1f}%) indicates potential underutilization."
        )

    if perimeter_built_delta > 10.0:
        score -= 24
        findings.append(
            f"Surrounding 35% perimeter buffer built-up rose +{perimeter_built_delta:.1f}% since {baseline['year']} — verify boundary encroachment."
        )

    if status_val == "violation" or unresolved_violations > 0:
        score -= 25
        findings.append(
            f"Active compliance flag / violation record ({unresolved_violations} unresolved) lowers verification match."
        )

    if getattr(plot, "lease_paid", True) is False or getattr(plot, "water_charges_paid", True) is False:
        score -= 6
        findings.append("Financial dues pending on record.")

    score = max(22, min(98, int(round(score))))
    if score < 62 or status_val == "violation" or perimeter_built_delta > 14.0:
        verdict = "SUSPICIOUS"
    elif score < 80 or status_val == "underutilized":
        verdict = "NEEDS REVIEW"
    else:
        verdict = "VERIFIED"

    pixel_ratio = recent["valid_pixels"] / max(recent["total_pixels"], 1)
    confidence = int(min(97, max(72, round(74 + pixel_ratio * 22))))

    return score, verdict, confidence, findings


def analyze_plot_satellite(plot, unresolved_violations: int = 0) -> Dict[str, Any]:
    """Run live Copernicus Sentinel-2 spectral & change-detection analysis for a plot."""
    ring = _prepare_ring(plot)
    clat = float(getattr(plot, "center_lat", None) or 21.2514)
    clng = float(getattr(plot, "center_lng", None) or 81.6296)
    bbox = _padded_bbox(ring)
    wayback = get_wayback_releases()

    token = _get_cdse_token()
    if not token:
        raise RuntimeError("Copernicus CDSE credentials (CDSE_CLIENT_ID / CDSE_CLIENT_SECRET) are not configured or invalid.")

    now = datetime.now(timezone.utc)
    recent_start = (now - timedelta(days=180)).strftime("%Y-%m-%dT00:00:00Z")
    now_iso = now.strftime("%Y-%m-%dT23:59:59Z")
    outer_ring = _expand_ring(ring, clat, clng, scale=1.35)

    with ThreadPoolExecutor(max_workers=5) as pool:
        f_scene = pool.submit(_get_latest_scene_info, token, bbox)
        f_yearly = pool.submit(
            _query_cdse_statistics, token, ring, "2021-01-01T00:00:00Z", "2026-01-01T00:00:00Z", "P1Y"
        )
        f_recent = pool.submit(_query_cdse_statistics, token, ring, recent_start, now_iso, "P90D")
        f_outer_base = pool.submit(
            _query_cdse_statistics, token, outer_ring, "2021-01-01T00:00:00Z", "2022-01-01T00:00:00Z", "P1Y"
        )
        f_outer_now = pool.submit(_query_cdse_statistics, token, outer_ring, recent_start, now_iso, "P90D")

        acq_date, cloud_cover = f_scene.result()
        yearly = f_yearly.result()
        recent_list = f_recent.result()
        outer_base = f_outer_base.result()
        outer_now = f_outer_now.result()

    if not yearly and not recent_list:
        raise RuntimeError("No cloud-free Sentinel-2 observations returned for this polygon.")

    recent = dict(recent_list[-1] if recent_list else yearly[-1])
    recent["year"] = str(now.year)
    baseline = yearly[0] if yearly else recent

    # Append current year reading to yearly trend if not already represented
    timeseries = list(yearly)
    if recent_list:
        timeseries.append(
            {
                "year": f"{now.year} (Now)",
                "from": recent["from"],
                "to": recent["to"],
                "ndvi": recent["ndvi"],
                "ndbi": recent["ndbi"],
                "built_pct": recent["built_pct"],
                "veg_pct": recent["veg_pct"],
            }
        )

    perimeter_delta = 0.0
    if outer_base and outer_now:
        perimeter_delta = round(outer_now[-1]["built_pct"] - outer_base[0]["built_pct"], 1)

    score, verdict, confidence, findings = _compute_verdict(
        plot, baseline, recent, perimeter_delta, unresolved_violations
    )

    return {
        "source": "sentinel-2-l2a",
        "acquisition_date": acq_date or recent["to"],
        "cloud_cover_pct": cloud_cover if cloud_cover is not None else 0.0,
        "baseline_ndvi": baseline["ndvi"],
        "recent_ndvi": recent["ndvi"],
        "baseline_ndbi": baseline["ndbi"],
        "recent_ndbi": recent["ndbi"],
        "baseline_built_pct": baseline["built_pct"],
        "built_up_pct": recent["built_pct"],
        "vegetation_pct": recent["veg_pct"],
        "perimeter_built_delta": perimeter_delta,
        "reality_score": score,
        "verdict": verdict,
        "confidence": confidence,
        "findings": findings,
        "timeseries": timeseries,
        "wayback_before_date": wayback["before"]["date"],
        "wayback_after_date": wayback["after"]["date"],
    }


def _lnglat_to_tile_xy(lng: float, lat: float, zoom: int) -> Tuple[float, float]:
    n = 1 << zoom
    x = (lng + 180.0) / 360.0 * n
    lat_rad = math.radians(max(-85.05, min(85.05, lat)))
    y = (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n
    return x, y


def _draw_plot_outline(
    img: Image.Image,
    ring: List[List[float]],
    bbox: Tuple[float, float, float, float],
    color=(255, 90, 31, 235),
) -> Image.Image:
    """Draw a translucent allotted plot polygon outline onto the cropped satellite image."""
    min_lng, min_lat, max_lng, max_lat = bbox
    w, h = img.size
    pts = []
    for lng, lat in ring:
        px = (lng - min_lng) / max(max_lng - min_lng, 1e-9) * w
        py = (max_lat - lat) / max(max_lat - min_lat, 1e-9) * h
        pts.append((px, py))

    if len(pts) >= 3:
        base = img.convert("RGBA")
        layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
        draw = ImageDraw.Draw(layer)
        # Subtle 12% translucent fill so roofs/vegetation inside remain clearly visible
        fill_rgba = (color[0], color[1], color[2], 32)
        draw.polygon(pts, fill=fill_rgba)
        draw.line(pts, fill=color, width=2)
        return Image.alpha_composite(base, layer).convert("RGB")
    return img


def _fetch_wayback_crop(
    release_id: str,
    ring: List[List[float]],
    bbox: Tuple[float, float, float, float],
    width: int = 480,
    height: int = 320,
) -> bytes:
    min_lng, min_lat, max_lng, max_lat = bbox
    zoom = 17
    x_min_f, y_min_f = _lnglat_to_tile_xy(min_lng, max_lat, zoom)
    x_max_f, y_max_f = _lnglat_to_tile_xy(max_lng, min_lat, zoom)

    if (x_max_f - x_min_f) > 4 or (y_max_f - y_min_f) > 4:
        zoom = 16
        x_min_f, y_min_f = _lnglat_to_tile_xy(min_lng, max_lat, zoom)
        x_max_f, y_max_f = _lnglat_to_tile_xy(max_lng, min_lat, zoom)

    tx0, ty0 = int(math.floor(x_min_f)), int(math.floor(y_min_f))
    tx1, ty1 = int(math.floor(x_max_f)), int(math.floor(y_max_f))

    cols = max(1, tx1 - tx0 + 1)
    rows = max(1, ty1 - ty0 + 1)
    mosaic = Image.new("RGB", (cols * 256, rows * 256), (15, 23, 42))

    def _fetch_tile(tx: int, ty: int):
        url = (
            f"https://wayback.maptiles.arcgis.com/arcgis/rest/services/"
            f"World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/{release_id}/{zoom}/{ty}/{tx}"
        )
        try:
            r = requests.get(url, timeout=12)
            if r.status_code == 200:
                return tx, ty, Image.open(BytesIO(r.content)).convert("RGB")
        except Exception:
            pass
        return tx, ty, None

    coords = [(tx, ty) for tx in range(tx0, tx1 + 1) for ty in range(ty0, ty1 + 1)]
    with ThreadPoolExecutor(max_workers=6) as pool:
        for tx, ty, tile_img in pool.map(lambda c: _fetch_tile(*c), coords):
            if tile_img is not None:
                mosaic.paste(tile_img, ((tx - tx0) * 256, (ty - ty0) * 256))

    crop_box = (
        int((x_min_f - tx0) * 256),
        int((y_min_f - ty0) * 256),
        int((x_max_f - tx0) * 256),
        int((y_max_f - ty0) * 256),
    )
    # Guard zero-area crop
    if crop_box[2] > crop_box[0] + 4 and crop_box[3] > crop_box[1] + 4:
        mosaic = mosaic.crop(crop_box)

    resized = mosaic.resize((width, height), Image.Resampling.LANCZOS)
    outlined = _draw_plot_outline(resized, ring, bbox)

    buf = BytesIO()
    outlined.save(buf, format="PNG")
    return buf.getvalue()


PROCESS_EVALSCRIPTS = {
    "sentinel_rgb": """//VERSION=3
function setup() {
  return { input: ["B04", "B03", "B02"], output: { bands: 3 } };
}
function evaluatePixel(s) {
  return [2.8 * s.B04, 2.8 * s.B03, 2.8 * s.B02];
}
""",
    "sentinel_ndvi": """//VERSION=3
function setup() {
  return { input: ["B04", "B08"], output: { bands: 3 } };
}
function evaluatePixel(s) {
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 1e-6);
  if (ndvi < 0.0) return [0.35, 0.25, 0.22];
  if (ndvi < 0.2) return [0.85, 0.65, 0.35];
  if (ndvi < 0.4) return [0.65, 0.82, 0.30];
  return [0.08, 0.62, 0.25];
}
""",
    "sentinel_ndbi": """//VERSION=3
function setup() {
  return { input: ["B04", "B08", "B11"], output: { bands: 3 } };
}
function evaluatePixel(s) {
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 1e-6);
  let ndbi = (s.B11 - s.B08) / (s.B11 + s.B08 + 1e-6);
  if (ndbi > 0.05 && ndvi < 0.25) return [0.94, 0.27, 0.27];
  if (ndbi > -0.04 && ndvi < 0.30) return [0.96, 0.62, 0.04];
  if (ndvi >= 0.35) return [0.10, 0.55, 0.28];
  return [0.18, 0.24, 0.34];
}
""",
}


def _fetch_sentinel_process_image(
    mode: str,
    ring: List[List[float]],
    bbox: Tuple[float, float, float, float],
    width: int = 480,
    height: int = 320,
) -> bytes:
    token = _get_cdse_token()
    if not token:
        raise RuntimeError("CDSE token unavailable")

    now = datetime.now(timezone.utc)
    from_iso = (now - timedelta(days=150)).strftime("%Y-%m-%dT00:00:00Z")
    to_iso = now.strftime("%Y-%m-%dT23:59:59Z")

    payload = {
        "input": {
            "bounds": {"bbox": [bbox[0], bbox[1], bbox[2], bbox[3]]},
            "data": [
                {
                    "type": "sentinel-2-l2a",
                    "dataFilter": {
                        "timeRange": {"from": from_iso, "to": to_iso},
                        "maxCloudCoverage": 25,
                    },
                    "processing": {"mosaickingOrder": "leastCC"},
                }
            ],
        },
        "output": {
            "width": width,
            "height": height,
            "responses": [{"identifier": "default", "format": {"type": "image/png"}}],
        },
        "evalscript": PROCESS_EVALSCRIPTS[mode],
    }

    resp = requests.post(
        CDSE_PROCESS_URL,
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json=payload,
        timeout=25,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"CDSE Process API error ({resp.status_code}): {resp.text[:200]}")

    img = Image.open(BytesIO(resp.content)).convert("RGB")
    outlined = _draw_plot_outline(img, ring, bbox, color=(255, 255, 255, 235))
    buf = BytesIO()
    outlined.save(buf, format="PNG")
    return buf.getvalue()


def get_plot_imagery(plot, mode: str = "wayback_after") -> Tuple[bytes, str]:
    """Return PNG bytes for requested satellite visualization mode (with LRU cache)."""
    cache_key = f"{plot.plot_id}:{mode}"
    now = time.time()
    with _cache_lock:
        if cache_key in _image_cache:
            ts, data, mime = _image_cache[cache_key]
            if now - ts < IMAGE_CACHE_TTL:
                _image_cache.move_to_end(cache_key)
                return data, mime

    ring = _prepare_ring(plot)
    bbox = _padded_bbox(ring)
    wayback = get_wayback_releases()

    if mode == "wayback_before":
        img_bytes = _fetch_wayback_crop(wayback["before"]["release"], ring, bbox)
    elif mode == "wayback_after":
        img_bytes = _fetch_wayback_crop(wayback["after"]["release"], ring, bbox)
    elif mode in PROCESS_EVALSCRIPTS:
        img_bytes = _fetch_sentinel_process_image(mode, ring, bbox)
    else:
        raise ValueError(f"Unsupported imagery mode: {mode}")

    with _cache_lock:
        _image_cache[cache_key] = (now, img_bytes, "image/png")
        _image_cache.move_to_end(cache_key)
        while len(_image_cache) > MAX_IMAGE_CACHE:
            _image_cache.popitem(last=False)
    return img_bytes, "image/png"
