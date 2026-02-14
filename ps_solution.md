# Problem Statement Solution

## 🎯 Problem Statement (CSIDC Hackathon)

**Automated Monitoring and Compliance of Industrial Land Allotments**

CSIDC manages 10,000+ industrial plots across Chhattisgarh. Manual monitoring is:
- Time-consuming and expensive
- Prone to human error
- Unable to detect violations in real-time
- Lacks historical tracking

---

## 💡 Our Solution

A **web-based satellite monitoring platform** that automates compliance verification using **AI-powered image analysis**. The system detects encroachment, unauthorized construction, and underutilization by comparing allotted boundaries with current satellite imagery.

---

## 🔄 Complete System Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                    DATA INGESTION LAYER                         │
├─────────────────────────────────────────────────────────────────┤
│  Satellite Imagery    →    Plot Boundaries    →    GIS Data     │
│  (Sentinel-2/Landsat)      (Shapefiles)           (Coordinates) │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   AI ANALYSIS ENGINE (Simulated)                │
├─────────────────────────────────────────────────────────────────┤
│  1. Image Preprocessing     →  Cloud removal, normalization     │
│  2. Change Detection        →  Compare before/after images      │
│  3. Encroachment Detection  →  Overlay AI mask on Plot Polygon  │
│  4. Area Calculation        →  Actual vs. Allotted land usage   │
└───────────────────────────────┬─────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   WEB APPLICATION (Live Prototype)              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐    ┌────────────────────────────────────┐  │
│  │   LOGIN PAGE    │───▶│           DASHBOARD                │  │
│  │  (Role Based)   │    │  - Real-time Stats & Alerts        │  │
│  └─────────────────┘    │  - Interactive Map (OpenLayers)    │  │
│                         │  - Theme Toggle (Light/Dark)       │  │
│                         └──────────────────┬─────────────────┘  │
│                                            │                    │
│         ┌───────────────────────┬──────────┴────────────┐       │
│         ▼                       ▼                       ▼       │
│  ┌─────────────┐    ┌─────────────────┐    ┌─────────────────┐  │
│  │  AI ANALYST │    │  DRONE DISPATCH │    │   REPORTS &     │  │
│  │  - Insights │    │  - Flight Plan  │    │   ANALYTICS     │  │
│  │  - Risk Var │    │  - Waypoints    │    │  - Cost Savings │  │
│  │  - Sat View │    │  - Coverage Map │    │  - PDF Export   │  │
│  └─────────────┘    └─────────────────┘    └─────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## 🗺️ Key Features & User Flow

### 1. Advanced Geospatial Monitoring
*   **Cluster Visualization**: Plots are grouped by industrial area (e.g., Siltara, Urla, Raipur Bypass) with auto-generated boundary lines.
*   **Encroachment Overlays**: Violation plots feature a **Red Dashed Outline** showing the AI-detected encroachment area (simulated at +25% scale) directly on the map.
*   **Dual-Layer Map**: Toggle between Standard Road Map and Satellite Imagery.

### 2. AI Analyst Integration
*   **Automated Risk Scoring**: Select a plot to see its AI Risk Score (0-100).
*   **Change Detection**: Visual comparison of Baseline (2020) vs Current (2024) imagery.
*   **Recommendations**: AI-suggested actions (e.g., "Initiate Drone Survey", "Issue Notice").

### 3. Drone Dispatch System
*   **Mission Planning**: For high-risk or underutilized plots, analysts can plan drone missions.
*   **Interactive Waypoints**: Define flight paths and generate coverage maps instantly.

### 4. Verification & Reporting
*   **Role-Based Access**: 
    *   **Admin**: Full control.
    *   **Analyst**: Flag violations, plan missions.
    *   **Viewer**: Read-only access.
*   **PDF Generation**: Download comprehensive compliance reports with one click.

---

## 🎨 Color-Coding System

| Status | Color | Visual Indicator | Meaning |
|--------|-------|------------------|---------|
| 🟢 Compliant | Green (#10b981) | Solid Polygon | Land usage within allotted bounds |
| 🔴 Violation | Red (#ef4444) | **+ Red Dashed Overlay** | Encroachment detected beyond boundary |
| 🟡 Underutilized | Yellow (#f59e0b) | Solid Polygon | <50% of allotted land being used |
| 🔵 Industrial Area | Gray (#94a3b8) | Dashed Box | Boundary of the industrial cluster |
| 🚁 Drone Required | Orange Badge | Icon Marker | High-risk plot needing verification |

---

## 💰 Value Proposition

### Without Our System
- Manual inspection cost: ₹5,000-10,000 per plot
- Time per plot: 2-3 days
- 10,000 plots = ₹5-10 Crore + 2-3 years

### With Our System
- Satellite monitoring: ₹500 per plot
- Time per plot: Instant (automated)
- 10,000 plots = ₹50 Lakh + 1 month

**Savings: ~₹4.5 Crore + 95% time reduction**

---

## �️ Implementation Details

*   **Frontend**: React (Vite), OpenLayers (Map), Recharts (Analytics)
*   **Backend**: FastAPI, SQLAlchemy (SQLite), JWT Auth
*   **Data**: Mock database v3 (Seeded with 60+ plots, 100% violation encroachment generation)
