# GeoProof - Independent Reality Layer for Government & Infrastructure

## 🎯 What We've Built

**GeoProof** verifies whether infrastructure that was promised, paid for, and reported as completed actually exists in the real world — using satellite imagery, UAVs, AI and geospatial evidence. 

It is an active, analytical engine acting as a **digital verification layer** between government money and physical reality.

---

## 🚀 The Core Workflow (Satellite-to-Drone)

### 1. Autonomous Satellite Analysis (The Filter)
*   **Reality Engine**: The system pulls near real-time satellite imagery (e.g. Sentinel-2) and uses AI to perform semantic segmentation against expected blueprints.
*   **Reality Score**: Every plot is instantly graded. A low Reality Score indicates a massive discrepancy (e.g., claiming a factory is built, but the AI detects 100% vegetation).
*   **Abnormal Utilities**: Integrates smart-meter data to detect sudden drops in electricity usage, indicating abandoned plots.

### 2. Audit Targets (The Queue)
*   **Target Audits**: Instead of flying drones over 100% of the land, GeoProof ranks all plots by their "Reality Gap".
*   **High Priority Flagging**: The AI flags only the top ~10% of highly suspicious plots for manual verification.

### 3. UAV Operations (The Execution)
*   **On-Demand Drone Dispatch**: From the dashboard, auditors click "Dispatch" to ping a work order to a local Drone-as-a-Service (DaaS) provider.
*   **Cryptographic Verification**: Third-party drone pilots upload high-res imagery, which is validated using EXIF metadata (GPS + Timestamps) to prevent fraud.

### 4. Verification Analytics (The Impact)
*   **Autonomous Verification Savings**: Calculates the exact ROI for the government by showing the millions of rupees saved by filtering plots with AI before sending drones.

---

## ✅ Completed Technical Features

### Backend (FastAPI + SQLAlchemy)

| Feature | Status |
|---------|--------|
| Optimized N+1 Query Handling for Scale | ✅ Complete |
| Reality Score Calculation Engine | ✅ Complete |
| Drone Dispatch / Audit Targets API | ✅ Complete |
| Analytics & Cost Savings Aggregation | ✅ Complete |
| PDF Report Generation | ✅ Complete |
| Massive Database Seeding (~2,375 plots) | ✅ Complete |

### Frontend (React + Vite + OpenLayers)

| Feature | Status |
|---------|--------|
| **Interactive Map with Deterministic Plot Data** | ✅ Complete |
| **Verify Tab (CSIDC Claims vs Geo Evidence)** | ✅ Complete |
| **Verification Analytics Dashboard** | ✅ Complete |
| **Audit Targets (Priority Queue)** | ✅ Complete |
| **UAV Operations Pipeline** | ✅ Complete |
| **Light/Dark Mode Theme Toggle** | ✅ Complete |
| **Verification Reports (jsPDF integration)** | ✅ Complete |

---

## 📁 Project Structure

```
IITR_HACKATHON_PROTOTYPE/
├── backend/
│   ├── main.py              # FastAPI app entry
│   ├── models.py            # SQLAlchemy models
│   ├── seed_data.py         # Mock data generator (Scale: 2,375 plots)
│   └── routers/             # API endpoints (inspections, analytics, etc)
│
├── frontend/
│   ├── src/
│   │   ├── components/      
│   │   │   ├── Map/         # MapComponent (OpenLayers logic)
│   │   │   ├── PlotPanel/   # Reality Score & Verification Engine
│   │   │   ├── DroneDispatch/ # UAV Mission Modal
│   │   │   └── Sidebar/     # Navigation & Theme Toggle
│   │   ├── pages/           # Dashboard, Analytics, Audit Targets, UAV Operations, Reports
│   │   └── index.css        # Global Styles
│   └── package.json
```

---

## 📊 Current Data Scale (Mocked for Pitch)

| Metric | Value |
|--------|-------|
| **Total Plots Monitored** | **~2,375** |
| Suspicious Claims Detected | ~770 |
| Utility Bills Processed | ~28,500 (12 months per plot) |
| Simulated Savings | ~60% reduction in audit costs |

---

## 👥 Demo Users

| Role | Username | Password | Access Level |
|------|----------|----------|--------------|
| **Admin** | `admin` | `admin123` | Full Access (Can Dispatch UAVs) |
| **Analyst** | `analyst` | `analyst123` | View + Generate Reports |
| **Viewer** | `viewer` | `viewer123` | Read Only |
