# GeoProof — Project Overview, Architecture & Complete Website Flow

**GeoProof** is an automated industrial land monitoring and compliance verification platform built for **CSIDC (Chhattisgarh State Industrial Development Corporation)**. It acts as an independent **reality layer** between official government allotment records and physical ground truth — combining real cadastral parcels, **Copernicus Sentinel-2 L2A** satellite telemetry, **Esri World Imagery Wayback** history, smart-meter utility anomalies, **Google Gemini** AI analysis, and targeted **UAV (drone)** dispatch.

---

## 1. The Problem

CSIDC manages thousands of industrial plots across Chhattisgarh. Manual ground audits are:
- **Slow & expensive:** Visiting every plot physically costs thousands of rupees per parcel and takes months to years across a state-wide portfolio.
- **Blind to gradual encroachment:** Unauthorized boundary expansion, stalled construction, or idle/vacant allotted plots go unnoticed between periodic inspections.
- **Disconnected from evidence:** Allotment registers, satellite views, electricity drops, violation logs, and field verification records sit in separate silos.

## 2. Our Solution: The Satellite-to-UAV Reality Engine

Instead of sending field teams to 100% of plots blindly, GeoProof uses a **tiered verification funnel**:

1. **Ingest & Map Real Parcels** — Loads all **2,367 CSIDC industrial plots** across **34 industrial areas** onto a crisp 2D geospatial survey console (`GeoProof Field Instrument`).
2. **Screen with Live Satellite Telemetry** — Runs on-demand **Sentinel-2 L2A** spectral analysis (`NDVI`, `NDBI`, built-up %, vegetation %, and a `+35%` perimeter encroachment buffer) plus historical **Esri Wayback** visual comparison (`2020` vs latest).
3. **Score & Rank Reality Gaps** — Computes a **Reality Score (0–100)** and verdict (`VERIFIED`, `NEEDS REVIEW`, `SUSPICIOUS`) combining satellite evidence, compliance status, unresolved violations, and dues — alongside electricity-drop anomaly scoring in the audit queue.
4. **Analyze with Context-Aware AI** — Feeds plot records, violation history, drone logs, and live `SatelliteScan` metrics into **Gemini** for executive risk summaries, recommendations, Q&A chat, deed extraction, and Show Cause Notice drafting.
5. **Dispatch UAVs Only Where Needed** — Routes high-risk or manually flagged parcels into a structured **UAV Operations** dispatch and verification workflow, backed by PDF dossiers and compliance reports.

---

## 3. System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React 18 + Vite + OpenLayers 2D)"]
        UI["Field Instrument UI\n(DAY Bone / OPS Graphite)"]
        MAP["OpenLayers 2D Map\n(2,367 GeoJSON Parcels)"]
        SWIPE["Optical Swipe\n(2020 / NDBI / NDVI)"]
    end

    subgraph API["Backend (FastAPI + SQLAlchemy)"]
        AUTH["JWT Auth & RBAC\n(/auth)"]
        CORE["Plots, Violations, Alerts,\nAnalytics, Inspections, Reports"]
        SAT["Satellite Engine\n(/satellite)"]
        AI["AI Analyst & Deed OCR\n(/ai)"]
        UAV["UAV Dispatch Queue\n(/drone)"]
    end

    subgraph DB["Persistence"]
        SQL["SQLite (local)\nPostgreSQL (prod DATABASE_URL)"]
    end

    subgraph EXT["External Services"]
        CDSE["Copernicus CDSE\n(Sentinel-2 L2A Catalog,\nStatistical & Process APIs)"]
        ESRI["Esri ArcGIS Tiles\n(Gray Canvas, World Imagery\n& Wayback WMTS)"]
        GEM["Google Gemini API\n(gemini-2.5-flash ->\ngemini-flash-latest)"]
    end

    UI --> API
    MAP --> ESRI
    MAP -->|"static /data/csidc_plots.geojson"| UI
    SWIPE --> SAT
    AUTH --> SQL
    CORE --> SQL
    UAV --> SQL
    SAT --> CDSE
    SAT --> ESRI
    SAT --> SQL
    AI --> GEM
    AI --> SQL
```

---

## 4. Tech Stack

### Frontend (`/frontend`)
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Framework | **React 18.2** + **Vite 5.0** | SPA shell, dev server, optimized production bundle |
| Routing & HTTP | **React Router DOM 6.21**, **Axios 1.6** | Protected routes and JWT-authenticated API calls (`VITE_API_URL`) |
| 2D Geospatial | **OpenLayers (`ol` 8.2)** | Keyless Esri 2D base/reference/satellite/Wayback layers, polygon rendering, encroachment drawing & geodesic area |
| Icons & UI | **Lucide React**, custom CSS tokens | **Field Instrument** design system (`DAY` light default / `OPS` dark) |
| Typography | **IBM Plex Sans** + **JetBrains Mono** | Prose clarity paired with `tabular-nums` telemetry readouts |
| Export | **jsPDF** + **jsPDF-AutoTable** | Client-side parcel evidence dossier PDF export and CSV export |

### Backend (`/backend`)
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| API Framework | **FastAPI** + **Uvicorn** | Async REST API with automatic OpenAPI docs at `/docs` |
| ORM & Database | **SQLAlchemy 2.0**, **SQLite** / **PostgreSQL** (`psycopg2-binary`) | Defaults to `backend/csidc_monitoring_v3.db`; auto-switches via `DATABASE_URL` |
| Auth & Security | **python-jose** (JWT HS256), **passlib + bcrypt** | Role-based access control (`admin`, `analyst`, `viewer`), env-loaded `SECRET_KEY` |
| Satellite & Imaging | **requests**, **Pillow (PIL)** | Copernicus CDSE OAuth2 client credentials, parallel Catalog/Statistical/Process calls, Wayback WMTS tile stitching & translucent polygon compositing |
| AI Integration | **google-genai** | `gemini-2.5-flash` (with `gemini-flash-latest` fallback) for risk analysis, chat, anomalies, recommendations, Show Cause Notices, and deed OCR |
| Reporting | **ReportLab** | Server-side compliance and violations PDF report generation |
| Config | **python-dotenv**, **Pydantic** | Environment loading and request/response validation |

### External Map & Satellite Providers
- **Esri World Light Gray / Dark Gray Canvas + Reference** (keyless 2D vector-style basemaps matching `DAY` / `OPS` themes)
- **Esri World Imagery** (high-resolution optical base layer)
- **Esri World Imagery Wayback** (keyless archival WMTS releases resolved dynamically, comparing ~`2020-01-08` vs latest release)
- **Copernicus Data Space Ecosystem (CDSE) — Sentinel-2 L2A** (multispectral bands `B02`, `B03`, `B04`, `B08`, `B11`, `SCL`, `dataMask` for cloud-masked `NDVI`/`NDBI` stats and RGB/heatmap PNGs)

---

## 5. Dataset & Database Schema

`backend/seed_data.py` deterministically seeds the database directly from `frontend/public/data/csidc_plots.geojson` (assigning stable `CSIDC-UNMAPPED-{idx:04d}` codes to the 10 GeoJSON features with null `uid` so map polygons and DB rows match 1:1):

| Table | Seeded Scale | What It Stores |
| :--- | :---: | :--- |
| `plots` | **2,367** | Real CSIDC parcels across **34 industrial areas** (status, coordinates, encroachment boundary, dues, area) |
| `violations` | **391** | Encroachment / compliance records, affected area, resolution state |
| `alerts` | **23** | Severity-tagged operational alerts powering the header Alert LED dropdown |
| `drone_dispatches` | **4** | UAV work orders, flight status lifecycle, pilot notes |
| `field_verifications` | **2** | Ground/UAV verification records linked to dispatches |
| `utility_bills` | **1,800** | Monthly consumption records (including 12 power-drop anomaly series) |
| `satellite_scans` | Live on demand | Persisted Sentinel-2 metrics (`NDVI`, `NDBI`, built-up %, veg %, perimeter delta, timeseries, score, verdict) |
| `reports` | On demand | Generated PDF compliance/violation report history |
| `users` | **3** | Role-based accounts (`admin`, `analyst`, `viewer`) |

---

## 6. Step-by-Step Website Flow

```mermaid
flowchart TD
    A["1. Login (/login)\nJWT + Role"] --> B["2. Dashboard (/)\n2,367 Parcels + 4 KPI Cards"]
    B --> C["3. Explore 2D Map\nMAP / SAT / 2020 + Filter Pills"]
    C --> D["4. Select Plot\nPlotPanel Slides Open (Reflows Map)"]
    D --> E["5a. Live Sentinel-2 Scan\nReality Score + Spectral Bars + 2021-2026 Trend"]
    D --> F["5b. Optical Swipe\n2020 vs Latest | NDBI | NDVI"]
    D --> G["5c. Manual Encroach Draw\nPolygon -> Geodesic sqm -> POST /violations/"]
    D --> H["5d. AI Analyst Tab\nSummary, Chat, Notice Draft"]
    E --> I["6. Auto-Flag or Dispatch UAV\nPOST /drone/dispatch"]
    G --> I
    I --> J["7. UAV Ops (/verification)\n5-Node Lifecycle + Field Verdict"]
    B --> K["8. Analytics (/analytics)\nROI, Area Breakdown, Trends"]
    B --> L["9. Audit Targets (/inspections)\nPriority Queue + Power-Drop Detection"]
    B --> M["10. Reports (/reports)\nReportLab PDFs + Export History"]
    B --> N["11. Admin: + Add Plot / CSV Export / Alert Rules"]
```

### Step 1 — Authentication & Session (`/login`)
1. User lands on the Field Instrument login screen featuring the animated `AsciiTopo` topographic contour backdrop and role preset buttons.
2. Submits credentials to `POST /auth/login`.
3. Backend verifies the bcrypt hash and returns a signed **JWT access token** + user role (`admin`, `analyst`, or `viewer`).
4. Token is persisted client-side and attached by `frontend/src/api/axios.js` to every protected request. Unauthenticated visitors hitting any route are redirected back to `/login` by `ProtectedRoute`.

### Step 2 — Console Initialization (`/` — Channel `01`)
1. **Theme & Chrome:** `ThemeContext` defaults to **`DAY`** (Braun Bone light mode) and lets users flip between **`DAY` / `OPS`** via the sidebar rocker. All surfaces, charts, popups, and modals consume unified CSS custom properties.
2. **Navigation Rail:** Switches across channels `01 Dashboard`, `02 Analytics`, `03 Reports`, `04 UAV Ops`, and `05 Audit Targets`, plus `Alert Rules`, `Sign Out`, and a live `S2-L2A LIVE` indicator LED.
3. **Command Palette (`Ctrl+K` / `⌘K`):** Instant fuzzy jump across industrial plots, routes, and theme switching.
4. **Parallel Load:**
   - Fetches `frontend/public/data/csidc_plots.geojson` directly via `fetch()`, tags `uid` in exact array order (`0..2366`) before handing features to OpenLayers (preventing R-tree reordering mismatches).
   - Queries `/plots/index`, KPI counts, and `/alerts/` for the header LED alert pill (`AlertsDropdown`).
5. **KPI Strip:** Displays 4 clickable LCD cards (`TOTAL PLOTS: 2,367`, `ALLOTTED: 1,304`, `AVAILABLE: 896`, `UNAVAILABLE: 166`) that filter the map in place.

### Step 3 — 2D Geospatial Exploration (`MapComponent`)
1. Renders a pure **2D OpenLayers** canvas initially centered on Raipur (`[81.69, 21.25]`, zoom `11`; crosshair button fits all of Chhattisgarh).
2. **Layer Bay Switcher:**
   - `MAP` — Keyless Esri World Light Gray (`DAY`) or Dark Gray (`OPS`) Canvas + Reference labels.
   - `SAT` — Esri World Imagery optical view.
   - `2020` — Keyless Esri World Imagery Wayback historical release (`~2020-01-08`).
   - `FILL BOUNDS` toggle shows/hides parcel fill colors while keeping outlines crisp.
3. **Live Telemetry Bar:** Displays cursor `LAT`, `LNG`, zoom `Z`, total `2,367 PARCELS`, and `EPSG:4326` projection.
4. Hovering any parcel displays a theme-aware tooltip; clicking pans/zooms smoothly and opens the reflowing **Plot Telemetry Panel** (no overlap — `ResizeObserver` triggers `map.updateSize()` automatically).

### Step 4 — Plot Telemetry & Live Sentinel-2 Scan (`PlotPanel` → `Overview`)
1. Displays the parcel UID, status LED badge, district, plot number, area (`sqm`), industrial park, and baseline **Reality Score** inside a recessed LCD screen bed.
2. Clicking **`Run Live Sentinel-2 Scan`** calls `POST /satellite/scan/{plot_ref}`, which runs 5 parallel jobs against Copernicus CDSE:
   - Latest clear scene metadata (`acquisition_date`, `cloud_cover_pct`) via the **Catalog API**.
   - Yearly `2021–2025` spectral statistics (`P1Y`) via the **Statistical API**.
   - Recent `180`-day statistics (`P90D`) using **`mosaickingOrder: "leastCC"`** so cloud-covered passes don't mask out `2026 (Now)`.
   - Baseline vs current stats on a **`+35%` expanded perimeter buffer** to flag outward boundary encroachment.
3. Computes and persists a `SatelliteScan` row containing built-up %, vegetation %, `NDVI`, `NDBI`, Reality Score (`22–98`), confidence %, human-readable findings, verdict (`VERIFIED` / `NEEDS REVIEW` / `SUSPICIOUS`), and the full `2021` → `2026 (Now)` trend.
4. If the verdict is `SUSPICIOUS`, authorized users (`admin`/`analyst`) see a one-click **`Flag`** action (`auto_flag=true`) that marks the plot as `violation`, requests drone review, and inserts a `HIGH` alert.

### Step 5 — Optical Swipe Comparison (`ImageComparison`)
1. Three modes right inside `Overview`:
   - **`2020`** — Esri Wayback `~2020-01-08` vs latest release.
   - **`NDBI`** — Live Sentinel-2 true-color RGB vs Built-up Index heatmap.
   - **`NDVI`** — Live Sentinel-2 true-color RGB vs Vegetation Index heatmap.
2. Served by `GET /satellite/imagery/{plot_ref}?mode=...` with an in-memory LRU cache and `Image.alpha_composite` overlay drawing a crisp **Survey Orange** border with a **12% translucent fill** so roofs, trees, and roads inside the parcel remain unobstructed.

### Step 6 — Encroachment Drawing, Spec & Verification Tabs
- **Mark Encroach (`admin`/`analyst`):** Activates OpenLayers `Draw` + `Modify` interactions on the map, computes live geodesic area (`sqm`), and **`Save Violation`** calls `POST /violations/` — persisting `encroachment_boundary` and flagging `drone_verification_required = True`.
- **`Spec` Tab:** Detailed allotment metadata, financial dues status, spectral timeseries trend chart (`TrendChart`), and one-click **PDF Evidence Dossier** download (`jsPDF`).
- **`Verify` Tab:** Shows the 5-node LED verification lifecycle, DB violation history, linked drone dispatch logs, and **`Dispatch UAV`** launcher (`DroneDispatchModal` with plot-code lookup fallback).

### Step 7 — AI Analyst (`PlotPanel` → `AI` Tab)
Calls `/ai/*` endpoints backed by **Gemini** (`gemini-2.5-flash` → `gemini-flash-latest` fallback) enriched with the latest `SatelliteScan` telemetry:
- `POST /ai/analyze` — Executive compliance/risk summary (cached by plot + violation count + latest scan ID).
- `POST /ai/anomalies` — Structured anomaly JSON findings.
- `POST /ai/recommend` — Prioritized next actions.
- `POST /ai/draft-notice` — Legal Show Cause Notice draft ready to copy/review.
- `POST /ai/chat` — Multi-turn Q&A grounded in that plot's real data.

### Step 8 — Console Channels (`02`–`05`) & Admin Tools
- **`02 Analytics` (`/analytics`):** Compliance KPIs, single `GROUP BY` industrial-area breakdown across all 34 zones, violation types, temporal trends, and satellite-vs-manual **drone cost savings** ROI.
- **`03 Reports` (`/reports`):** Generates downloadable **ReportLab** PDF reports (`/reports/generate/compliance`, `/reports/generate/violations`) and tracks history in `reports`.
- **`04 UAV Ops` (`/verification`):** Manage drone dispatch queues, status transitions (`dispatched` → verified), and submit field verification verdicts.
- **`05 Audit Targets` (`/inspections`):** Ranks plots by composite inspection urgency (including electricity consumption drops from `utility_bills`) using bulk-fetched queries with zero N+1 bottlenecks.
- **`+ Add Plot` (`admin`):** Modal with optional **AI Deed Extraction** (`POST /ai/extract-deed` strips markdown fences and parses JSON cleanly) and automatic box-polygon fallback if coordinates aren't drawn manually (`POST /plots/`).
- **`CSV` Export & `Alert Rules`:** One-click spreadsheet export from the Dashboard header and configurable notification preferences from the sidebar.

---

## 7. API Surface Overview

| Prefix | Key Endpoints | Purpose |
| :--- | :--- | :--- |
| `/auth` | `POST /login`, `POST /register`, `GET /me`, `GET /users` | JWT login, session & user roles |
| `/plots` | `GET /`, `GET /index`, `GET /areas`, `GET /by-code/{code}`, `POST /`, `PATCH /{id}` | Plot CRUD, fast lookup index & flags |
| `/satellite` | `GET /status`, `GET /scan/{ref}`, `POST /scan/{ref}`, `GET /imagery/{ref}` | Live CDSE Sentinel-2 scans & imagery |
| `/violations` | `GET /`, `POST /`, `PATCH /{id}`, `DELETE /{id}` | Violation logging & encroachment polygons |
| `/ai` | `POST /analyze`, `/chat`, `/anomalies`, `/recommend`, `/draft-notice`, `/extract-deed` | Gemini risk engine & deed OCR |
| `/drone` | `POST /dispatch`, `GET /queue`, `PATCH /{id}/status`, `POST /{id}/verify` | UAV dispatch & field verification |
| `/inspections` | `GET /schedule` | Urgency-ranked audit queue |
| `/analytics` | `GET /summary`, `/by-area`, `/violation-types`, `/drone-cost-savings`, `/trends` | Portfolio KPIs & ROI metrics |
| `/alerts` | `GET /`, `GET /unread-count`, `PATCH /{id}/read`, `PATCH /{id}/dismiss` | Operational alert feed |
| `/reports` | `POST /generate/compliance`, `POST /generate/violations`, `GET /history` | ReportLab PDF generation |
| `/notifications` | `GET /preferences`, `POST /preferences`, `GET /log`, `POST /send`, `POST /test` | Alert rules & dispatch logs |

---

## 8. Running Locally & Deployment

### Local Development
```powershell
# Backend (FastAPI on :8000)
cd backend
pip install -r requirements.txt
# Copy .env.example -> .env and set GEMINI_API_KEY, CDSE_CLIENT_ID, CDSE_CLIENT_SECRET
python -m uvicorn main:app --reload --port 8000

# Frontend (Vite on :5173)
cd frontend
npm install
npm run dev
```
- **Dashboard:** `http://localhost:5173`
- **API Docs (Swagger):** `http://localhost:8000/docs`

### Production Deployment Topology
- **Frontend:** Deploy `frontend/` to **Vercel** (`frontend/vercel.json` SPA rewrite) or **Render Static Site** (`render.yaml`), setting `VITE_API_URL` to the backend URL.
- **Backend:** Deploy `backend/` as a **Render Web Service** (`render.yaml`), setting:
  - `DATABASE_URL` → persistent PostgreSQL (Neon / Supabase / Render Postgres), then run `python seed_data.py` once.
  - `GEMINI_API_KEY`, `CDSE_CLIENT_ID`, `CDSE_CLIENT_SECRET`, `SECRET_KEY`, and `ALLOWED_ORIGINS`.

### Demo Credentials
| Role | Username | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `admin123` | Full access (add plots, flag violations, dispatch UAVs, run scans) |
| **Analyst** | `analyst` | `analyst123` | Run scans, flag violations, dispatch UAVs, generate reports |
| **Viewer** | `viewer` | `viewer123` | Read-only map, telemetry, analytics & report viewing |
